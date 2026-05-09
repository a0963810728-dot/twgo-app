import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import os from 'node:os';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import { openDb } from './db.js';
import { rowToOrder, orderToRow, rowToRecord } from './mappers.js';

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 4000);

if (IS_PRODUCTION && !process.env.JWT_SECRET) {
  console.error('[fatal] JWT_SECRET must be set in production. Refusing to start.');
  process.exit(1);
}
const JWT_SECRET = process.env.JWT_SECRET || 'tw-go-dev-secret-change-me';
const TOKEN_TTL = '12h';
const GOOGLE_WEB_CLIENT_ID = process.env.GOOGLE_WEB_CLIENT_ID
  || '380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com';

// Multi-client audience list for verifyIdToken. Sources, in priority:
//   1. GOOGLE_AUDIENCES env (comma-separated) — production / multi-platform
//   2. fallback to [GOOGLE_WEB_CLIENT_ID] — original single-audience behaviour
const GOOGLE_AUDIENCES = (() => {
  const raw = process.env.GOOGLE_AUDIENCES?.trim();
  if (raw) return raw.split(',').map((s) => s.trim()).filter(Boolean);
  return [GOOGLE_WEB_CLIENT_ID];
})();

const googleClient = new OAuth2Client();
async function verifyGoogleIdToken(idToken) {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: GOOGLE_AUDIENCES,
  });
  return ticket.getPayload();
}

const STATUS_FLOW = ['OPEN', 'ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED'];
const STATUS_LABEL = {
  OPEN: '新單待接', ASSIGNED: '已指派', HEADING_TO_PICKUP: '前往接客',
  ARRIVED: '已抵達', IN_TRANSIT: '行程中', COMPLETED: '已完成', CANCELLED: '已取消',
};
const PAYMENT_LABEL = {
  UNPAID: '未付款', AUTHORIZED: '已授權', PAID: '已收款', REFUNDED: '退款', CANCEL_FEE: '取消費',
};

const db = openDb();
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
const nowIso = () => new Date().toISOString();

const app = express();

const corsOriginsRaw = process.env.CORS_ORIGINS?.trim();
const corsAllowlist = corsOriginsRaw
  ? corsOriginsRaw.split(',').map((s) => s.trim()).filter(Boolean)
  : null;
const corsOptions = corsAllowlist
  ? {
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (corsAllowlist.includes(origin)) return cb(null, true);
        return cb(new Error(`CORS blocked: ${origin}`));
      },
    }
  : {};
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

// ---- Auth middleware --------------------------------------------------------
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'forbidden' });
    }
    next();
  };
}

// Returns true if user is allowed to access (read or mutate) an order row.
// ADMIN: all. CUSTOMER: only their own. DRIVER read: all. DRIVER mutate: only assigned (or unassigned for accept).
function ensureOrderAccess(row, user, mode = 'read') {
  if (!row || !user) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'CUSTOMER') return row.customer_id === user.sub;
  if (user.role === 'DRIVER') {
    if (mode === 'read') return true;
    return row.driver_id === user.sub;
  }
  return false;
}

// ---- Record helper ----------------------------------------------------------
const insertRecordStmt = db.prepare(`
  INSERT INTO management_records
    (id, order_id, action, title, description, created_at, actor_id, actor_name, actor_role,
     before_status, after_status, before_payment_status, after_payment_status)
  VALUES (@id, @order_id, @action, @title, @description, @created_at, @actor_id, @actor_name, @actor_role,
          @before_status, @after_status, @before_payment_status, @after_payment_status)
`);

function logRecord(input) {
  const row = {
    id: newId('rec'),
    order_id: input.orderId ?? null,
    action: input.action,
    title: input.title,
    description: input.description,
    created_at: nowIso(),
    actor_id: input.actorId ?? null,
    actor_name: input.actorName,
    actor_role: input.actorRole ?? null,
    before_status: input.beforeStatus ?? null,
    after_status: input.afterStatus ?? null,
    before_payment_status: input.beforePaymentStatus ?? null,
    after_payment_status: input.afterPaymentStatus ?? null,
  };
  insertRecordStmt.run(row);
}

// ---- Auth -------------------------------------------------------------------
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too many auth requests, please try later' },
});
app.use('/api/auth', authRateLimit);

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'username/password required' });
  const row = db.prepare(`SELECT * FROM users WHERE username = ?`).get(username);
  if (!row || !row.password_hash || row.password_hash !== sha256(password)) {
    return res.status(401).json({ error: 'invalid credentials' });
  }
  const token = jwt.sign({ sub: row.id, role: row.role, name: row.name }, JWT_SECRET, { expiresIn: TOKEN_TTL });
  res.json({
    token,
    user: { id: row.id, username: row.username, name: row.name, role: row.role, phone: row.phone, email: row.email },
  });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  const row = db.prepare(`SELECT id, username, name, role, phone, email FROM users WHERE id = ?`).get(req.user.sub);
  if (!row) return res.status(404).json({ error: 'user not found' });
  res.json(row);
});

app.post('/api/auth/google', async (req, res) => {
  const { idToken } = req.body || {};
  if (!idToken || typeof idToken !== 'string') {
    return res.status(400).json({ error: 'idToken required' });
  }

  let payload;
  try {
    payload = await verifyGoogleIdToken(idToken);
  } catch (err) {
    console.warn('[google] verifyIdToken failed:', err?.message);
    return res.status(401).json({ error: 'invalid Google id token' });
  }

  const { sub, email, email_verified, name, picture } = payload || {};
  if (!sub) return res.status(401).json({ error: 'invalid Google id token' });
  if (!email || !email_verified) {
    return res.status(401).json({ error: 'email not verified by Google' });
  }

  let row = db.prepare(`SELECT * FROM users WHERE google_id = ?`).get(sub);

  if (!row) {
    const emailMatch = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (emailMatch) {
      return res.status(409).json({
        error: 'needs_binding',
        hint: '此 Email 已有帳號，請以原帳號密碼登入後到設定頁綁定 Google 帳號。',
      });
    }
    const newUserId = `user-${crypto.randomBytes(6).toString('hex')}`;
    const username = `g_${String(sub).slice(-12)}`;
    const displayName = (name && name.trim()) || email.split('@')[0];
    db.prepare(`
      INSERT INTO users (id, username, password_hash, name, role, email, google_id, google_email, google_picture)
      VALUES (?, ?, '', ?, 'CUSTOMER', ?, ?, ?, ?)
    `).run(newUserId, username, displayName, email, sub, email, picture || null);
    row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(newUserId);
  }

  const token = jwt.sign({ sub: row.id, role: row.role, name: row.name }, JWT_SECRET, { expiresIn: TOKEN_TTL });
  res.json({
    token,
    user: {
      id: row.id,
      username: row.username,
      name: row.name,
      role: row.role,
      phone: row.phone,
      email: row.email,
      googleId: row.google_id,
      googlePicture: row.google_picture,
    },
  });
});

// ---- Orders -----------------------------------------------------------------
const selectOrderStmt = db.prepare(`SELECT * FROM dispatch_orders WHERE id = ?`);
const listOrdersStmt = db.prepare(`SELECT * FROM dispatch_orders ORDER BY created_at DESC`);
const listOrdersByCustomerStmt = db.prepare(`SELECT * FROM dispatch_orders WHERE customer_id = ? ORDER BY created_at DESC`);
const listOrdersByDriverStmt = db.prepare(`SELECT * FROM dispatch_orders WHERE driver_id = ? OR status = 'OPEN' ORDER BY created_at DESC`);

app.get('/api/orders', authenticate, (req, res) => {
  const { role, sub } = req.user;
  let rows;
  if (role === 'ADMIN') rows = listOrdersStmt.all();
  else if (role === 'DRIVER') rows = listOrdersByDriverStmt.all(sub);
  else rows = listOrdersByCustomerStmt.all(sub);
  res.json(rows.map(rowToOrder));
});

app.get('/api/orders/:id', authenticate, (req, res) => {
  const row = selectOrderStmt.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'order not found' });
  if (!ensureOrderAccess(row, req.user, 'read')) {
    return res.status(403).json({ error: 'forbidden' });
  }
  res.json(rowToOrder(row));
});

const insertOrderStmt = db.prepare(`
  INSERT INTO dispatch_orders (
    id, date, time, scheduled_at, package_id, service_type,
    pickup_lat, pickup_lng, dropoff_lat, dropoff_lng,
    people, amount, pickup, additional_pickups, dropoff, note,
    status, priority, eta_minutes, distance_km,
    created_at, accepted_at, completed_at, cancelled_at, cancellation_reason,
    driver_id, customer_id, created_by_role, created_by_user_id,
    total_fee, collect_from_customer, vendor_fee, tax, driver_net,
    rebate_bank_code, rebate_bank_account,
    customer_name, phone, email, payment_method, payment_status, flight_number
  ) VALUES (
    @id, @date, @time, @scheduled_at, @package_id, @service_type,
    @pickup_lat, @pickup_lng, @dropoff_lat, @dropoff_lng,
    @people, @amount, @pickup, @additional_pickups, @dropoff, @note,
    @status, @priority, @eta_minutes, @distance_km,
    @created_at, @accepted_at, @completed_at, @cancelled_at, @cancellation_reason,
    @driver_id, @customer_id, @created_by_role, @created_by_user_id,
    @total_fee, @collect_from_customer, @vendor_fee, @tax, @driver_net,
    @rebate_bank_code, @rebate_bank_account,
    @customer_name, @phone, @email, @payment_method, @payment_status, @flight_number
  )
`);

app.post('/api/orders', authenticate, (req, res) => {
  const body = req.body || {};
  const order = {
    ...body,
    id: body.id || newId('ord'),
    status: 'OPEN',
    priority: body.priority || '一般',
    etaMinutes: body.etaMinutes ?? 0,
    distanceKm: body.distanceKm ?? 0,
    createdAt: nowIso(),
    customerId: body.customerId || (req.user.role === 'CUSTOMER' ? req.user.sub : body.customerId),
    createdByRole: req.user.role,
    createdByUserId: req.user.sub,
  };
  insertOrderStmt.run(orderToRow(order));
  logRecord({
    orderId: order.id, action: 'ORDER_CREATED',
    title: '建立訂單', description: `${order.pickup} → ${order.dropoff}`,
    actorId: req.user.sub, actorName: req.user.name, actorRole: req.user.role,
    afterStatus: 'OPEN',
  });
  res.status(201).json(rowToOrder(selectOrderStmt.get(order.id)));
});

app.post('/api/orders/:id/accept', authenticate, requireRole('DRIVER', 'ADMIN'), (req, res) => {
  const row = selectOrderStmt.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'order not found' });
  if (row.status !== 'OPEN') return res.status(409).json({ error: 'order is not open' });
  const driverId = req.body?.driverId || req.user.sub;
  db.prepare(`UPDATE dispatch_orders SET status='ASSIGNED', driver_id=?, accepted_at=? WHERE id=?`)
    .run(driverId, nowIso(), row.id);
  logRecord({
    orderId: row.id, action: 'ORDER_ACCEPTED',
    title: '司機接單', description: `司機 ${driverId} 已接單`,
    actorId: req.user.sub, actorName: req.user.name, actorRole: req.user.role,
    beforeStatus: 'OPEN', afterStatus: 'ASSIGNED',
  });
  res.json(rowToOrder(selectOrderStmt.get(row.id)));
});

app.post('/api/orders/:id/advance', authenticate, requireRole('DRIVER', 'ADMIN'), (req, res) => {
  const row = selectOrderStmt.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'order not found' });
  if (!ensureOrderAccess(row, req.user, 'mutate')) {
    return res.status(403).json({ error: 'forbidden' });
  }
  const idx = STATUS_FLOW.indexOf(row.status);
  if (idx < 0 || idx >= STATUS_FLOW.length - 1) {
    return res.status(409).json({ error: 'cannot advance from current status' });
  }
  const nextStatus = STATUS_FLOW[idx + 1];
  const completedAt = nextStatus === 'COMPLETED' ? nowIso() : row.completed_at;
  db.prepare(`UPDATE dispatch_orders SET status=?, completed_at=? WHERE id=?`)
    .run(nextStatus, completedAt, row.id);
  logRecord({
    orderId: row.id, action: 'STATUS_ADVANCED',
    title: '狀態推進', description: `${STATUS_LABEL[row.status]} → ${STATUS_LABEL[nextStatus]}`,
    actorId: req.user.sub, actorName: req.user.name, actorRole: req.user.role,
    beforeStatus: row.status, afterStatus: nextStatus,
  });
  res.json(rowToOrder(selectOrderStmt.get(row.id)));
});

app.post('/api/orders/:id/cancel', authenticate, (req, res) => {
  const row = selectOrderStmt.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'order not found' });
  if (!ensureOrderAccess(row, req.user, 'mutate')) {
    return res.status(403).json({ error: 'forbidden' });
  }
  if (row.status === 'COMPLETED' || row.status === 'CANCELLED') {
    return res.status(409).json({ error: 'order already finalized' });
  }
  const reason = (req.body?.reason || '未提供取消原因').toString().slice(0, 500);
  db.prepare(`UPDATE dispatch_orders SET status='CANCELLED', cancelled_at=?, cancellation_reason=? WHERE id=?`)
    .run(nowIso(), reason, row.id);
  logRecord({
    orderId: row.id, action: 'ORDER_CANCELLED',
    title: '取消訂單', description: reason,
    actorId: req.user.sub, actorName: req.user.name, actorRole: req.user.role,
    beforeStatus: row.status, afterStatus: 'CANCELLED',
  });
  res.json(rowToOrder(selectOrderStmt.get(row.id)));
});

app.post('/api/orders/:id/payment', authenticate, requireRole('ADMIN'), (req, res) => {
  const row = selectOrderStmt.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'order not found' });
  const { paymentStatus, note } = req.body || {};
  if (!['UNPAID', 'AUTHORIZED', 'PAID', 'REFUNDED', 'CANCEL_FEE'].includes(paymentStatus)) {
    return res.status(400).json({ error: 'invalid paymentStatus' });
  }
  if (row.payment_status === paymentStatus) {
    return res.status(200).json({ ...rowToOrder(row), unchanged: true });
  }
  db.prepare(`UPDATE dispatch_orders SET payment_status=? WHERE id=?`).run(paymentStatus, row.id);
  logRecord({
    orderId: row.id, action: 'PAYMENT_UPDATED',
    title: '付款更新',
    description: note || `付款狀態調整為 ${PAYMENT_LABEL[paymentStatus]}`,
    actorId: req.user.sub, actorName: req.user.name, actorRole: req.user.role,
    beforePaymentStatus: row.payment_status || undefined,
    afterPaymentStatus: paymentStatus,
  });
  res.json(rowToOrder(selectOrderStmt.get(row.id)));
});

app.post('/api/orders/:id/notes', authenticate, requireRole('ADMIN'), (req, res) => {
  const row = selectOrderStmt.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'order not found' });
  const note = (req.body?.note || '').toString().trim();
  if (!note) return res.status(400).json({ error: 'note required' });
  logRecord({
    orderId: row.id, action: 'ADMIN_NOTE',
    title: '後台紀錄', description: note,
    actorId: req.user.sub, actorName: req.user.name, actorRole: 'ADMIN',
  });
  res.status(201).json({ ok: true });
});

// ---- Records ----------------------------------------------------------------
app.get('/api/records', authenticate, requireRole('ADMIN'), (req, res) => {
  const { action, orderId, limit } = req.query;
  const filters = [];
  const params = [];
  if (action) { filters.push('action = ?'); params.push(action); }
  if (orderId) { filters.push('order_id = ?'); params.push(orderId); }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const lim = Math.min(Number(limit) || 500, 2000);
  const rows = db.prepare(`SELECT * FROM management_records ${where} ORDER BY created_at DESC LIMIT ?`).all(...params, lim);
  res.json(rows.map(rowToRecord));
});

// ---- Health -----------------------------------------------------------------
app.get('/api/health', (_req, res) => res.json({ ok: true, time: nowIso() }));

app.use((err, _req, res, _next) => {
  console.error('[api error]', err);
  res.status(500).json({ error: 'internal error' });
});

function listLanIPv4() {
  const ifs = os.networkInterfaces();
  return Object.values(ifs)
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

app.listen(PORT, () => {
  console.log(`[tw-go-backend] listening on port ${PORT}`);
  console.log(`  - local: http://localhost:${PORT}`);
  for (const ip of listLanIPv4()) {
    console.log(`  - lan:   http://${ip}:${PORT}`);
  }
});
