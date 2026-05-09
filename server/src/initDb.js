import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { openDb, DB_PATH } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

const db = openDb();
db.exec(schema);

// Migration: ensure google auth columns exist on the users table for existing DBs,
// then add the unique index. Idempotent — safe to re-run.
const userColumns = db.prepare(`PRAGMA table_info(users)`).all().map(c => c.name);
const ensureUserColumn = (name, type) => {
  if (!userColumns.includes(name)) {
    db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
    userColumns.push(name);
    console.log(`[init-db] migration: added column users.${name}`);
  }
};
ensureUserColumn('google_id', 'TEXT');
ensureUserColumn('google_email', 'TEXT');
ensureUserColumn('google_picture', 'TEXT');
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id)`);

const hash = (pw) => crypto.createHash('sha256').update(pw).digest('hex');

const seedUsers = [
  { id: 'admin-001',    username: 'admin',    password: 'admin123',    name: '系統管理員', role: 'ADMIN' },
  { id: 'driver-001',   username: 'driver',   password: 'driver123',   name: '示範司機',   role: 'DRIVER' },
  { id: 'customer-001', username: 'customer', password: 'customer123', name: '示範乘客',   role: 'CUSTOMER' },
];

const insert = db.prepare(`INSERT OR IGNORE INTO users (id, username, password_hash, name, role) VALUES (?, ?, ?, ?, ?)`);
for (const u of seedUsers) {
  insert.run(u.id, u.username, hash(u.password), u.name, u.role);
}

console.log(`[init-db] schema ready at ${DB_PATH}`);
console.log(`[init-db] seeded ${seedUsers.length} demo users (admin/driver/customer with *123)`);
db.close();
