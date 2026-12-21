-- RUNWAY — schéma D1 (Cloudflare)
-- Appliqué avec : wrangler d1 migrations apply runway-db --remote

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  handle          TEXT    NOT NULL UNIQUE,
  title           TEXT    NOT NULL,
  subtitle        TEXT    NOT NULL DEFAULT '',
  vendor          TEXT    NOT NULL DEFAULT '',
  description     TEXT    NOT NULL DEFAULT '',
  details         TEXT    NOT NULL DEFAULT '',
  price_cents     INTEGER NOT NULL CHECK (price_cents >= 0),
  compare_at_cents INTEGER,
  image_url       TEXT    NOT NULL DEFAULT '',
  image_alt       TEXT    NOT NULL DEFAULT '',
  image_width     INTEGER NOT NULL DEFAULT 400,
  image_height    INTEGER NOT NULL DEFAULT 400,
  option_name     TEXT    NOT NULL DEFAULT 'Taille',
  status          TEXT    NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'draft', 'archived')),
  featured        INTEGER NOT NULL DEFAULT 0,
  position        INTEGER NOT NULL DEFAULT 0,
  seo_title       TEXT,
  seo_description TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_status ON products (status, position);

CREATE TABLE IF NOT EXISTS variants (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id   INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sku          TEXT,
  option_value TEXT    NOT NULL,
  price_cents  INTEGER,
  stock        INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  available    INTEGER NOT NULL DEFAULT 1,
  position     INTEGER NOT NULL DEFAULT 0,
  UNIQUE (product_id, option_value)
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON variants (product_id);

CREATE TABLE IF NOT EXISTS looks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  image_url   TEXT    NOT NULL DEFAULT '',
  position    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS look_items (
  look_id    INTEGER NOT NULL REFERENCES looks (id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  position   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (look_id, product_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id               TEXT    PRIMARY KEY,
  number           TEXT    NOT NULL UNIQUE,
  token            TEXT    NOT NULL,
  idempotency_key  TEXT    UNIQUE,
  status           TEXT    NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'paid', 'fulfilled', 'cancelled', 'refunded')),
  payment_method   TEXT    NOT NULL,
  payment_status   TEXT    NOT NULL DEFAULT 'unpaid'
                   CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  currency         TEXT    NOT NULL,
  customer_name    TEXT    NOT NULL,
  customer_email   TEXT    NOT NULL,
  customer_phone   TEXT,
  shipping_line1   TEXT    NOT NULL,
  shipping_line2   TEXT,
  shipping_postal  TEXT    NOT NULL,
  shipping_city    TEXT    NOT NULL,
  shipping_country TEXT    NOT NULL DEFAULT 'FR',
  notes            TEXT,
  subtotal_cents   INTEGER NOT NULL,
  discount_cents   INTEGER NOT NULL DEFAULT 0,
  shipping_cents   INTEGER NOT NULL DEFAULT 0,
  total_cents      INTEGER NOT NULL,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

CREATE TABLE IF NOT EXISTS order_items (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id         TEXT    NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id       INTEGER,
  variant_id       INTEGER,
  handle           TEXT,
  title            TEXT    NOT NULL,
  variant_title    TEXT,
  unit_price_cents INTEGER NOT NULL,
  quantity         INTEGER NOT NULL CHECK (quantity > 0),
  line_total_cents INTEGER NOT NULL,
  image_url        TEXT
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscribers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email      TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_counter (
  id    INTEGER PRIMARY KEY CHECK (id = 1),
  value INTEGER NOT NULL
);

INSERT OR IGNORE INTO order_counter (id, value) VALUES (1, 1000);

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('store_name', 'RUNWAY'),
  ('tagline', 'Try the look. Own the pieces.'),
  ('currency', 'EUR'),
  ('locale', 'fr-FR'),
  ('announcement', 'Livraison offerte dès 100 € · Retours gratuits sous 30 jours'),
  ('shipping_flat_cents', '590'),
  ('free_shipping_threshold_cents', '10000'),
  ('bundle_discount_percent', '10'),
  ('payment_cod', '1'),
  ('payment_bank', '1'),
  ('payment_bank_details', 'RIB communiqué par e-mail après validation de la commande.'),
  ('support_email', 'bonjour@runway.store'),
  ('instagram', ''),
  ('legal_company', 'RUNWAY Studio'),
  ('legal_address', ''),
  ('stock_tracking', '1');
