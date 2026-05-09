-- TW-Go Dispatch Backend Schema (SQLite)
-- All timestamps stored as ISO-8601 TEXT.

CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  username       TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  name           TEXT NOT NULL,
  role           TEXT NOT NULL CHECK (role IN ('CUSTOMER','DRIVER','ADMIN')),
  phone          TEXT,
  email          TEXT,
  google_id      TEXT,
  google_email   TEXT,
  google_picture TEXT,
  created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dispatch_orders (
  id                   TEXT PRIMARY KEY,
  date                 TEXT NOT NULL,
  time                 TEXT NOT NULL,
  scheduled_at         TEXT,
  package_id           TEXT,
  service_type         TEXT,
  pickup_lat           REAL,
  pickup_lng           REAL,
  dropoff_lat          REAL,
  dropoff_lng          REAL,
  people               INTEGER NOT NULL DEFAULT 1,
  amount               INTEGER NOT NULL DEFAULT 0,
  pickup               TEXT NOT NULL,
  additional_pickups   TEXT,
  dropoff              TEXT NOT NULL,
  note                 TEXT,
  status               TEXT NOT NULL CHECK (status IN ('OPEN','ASSIGNED','HEADING_TO_PICKUP','ARRIVED','IN_TRANSIT','COMPLETED','CANCELLED')),
  priority             TEXT NOT NULL DEFAULT '一般',
  eta_minutes          INTEGER NOT NULL DEFAULT 0,
  distance_km          REAL NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL,
  accepted_at          TEXT,
  completed_at         TEXT,
  cancelled_at         TEXT,
  cancellation_reason  TEXT,
  driver_id            TEXT,
  customer_id          TEXT,
  created_by_role      TEXT,
  created_by_user_id   TEXT,
  total_fee            TEXT NOT NULL DEFAULT '0',
  collect_from_customer TEXT NOT NULL DEFAULT '0',
  vendor_fee           TEXT NOT NULL DEFAULT '0',
  tax                  TEXT NOT NULL DEFAULT '0',
  driver_net           TEXT NOT NULL DEFAULT '0',
  rebate_bank_code     TEXT,
  rebate_bank_account  TEXT,
  customer_name        TEXT NOT NULL,
  phone                TEXT NOT NULL,
  email                TEXT,
  payment_method       TEXT NOT NULL,
  payment_status       TEXT CHECK (payment_status IN ('UNPAID','AUTHORIZED','PAID','REFUNDED','CANCEL_FEE')),
  flight_number        TEXT,
  FOREIGN KEY (driver_id)   REFERENCES users(id),
  FOREIGN KEY (customer_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_orders_status   ON dispatch_orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_driver   ON dispatch_orders(driver_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON dispatch_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_date     ON dispatch_orders(date);

CREATE TABLE IF NOT EXISTS management_records (
  id                     TEXT PRIMARY KEY,
  order_id               TEXT,
  action                 TEXT NOT NULL CHECK (action IN ('ORDER_CREATED','ORDER_ACCEPTED','STATUS_ADVANCED','ORDER_CANCELLED','PAYMENT_UPDATED','ADMIN_NOTE')),
  title                  TEXT NOT NULL,
  description            TEXT NOT NULL,
  created_at             TEXT NOT NULL,
  actor_id               TEXT,
  actor_name             TEXT NOT NULL,
  actor_role             TEXT,
  before_status          TEXT,
  after_status           TEXT,
  before_payment_status  TEXT,
  after_payment_status   TEXT,
  FOREIGN KEY (order_id) REFERENCES dispatch_orders(id),
  FOREIGN KEY (actor_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_records_order   ON management_records(order_id);
CREATE INDEX IF NOT EXISTS idx_records_action  ON management_records(action);
CREATE INDEX IF NOT EXISTS idx_records_created ON management_records(created_at);
