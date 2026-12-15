CREATE TABLE IF NOT EXISTS companies (id text PRIMARY KEY, name text NOT NULL);
  CREATE TABLE IF NOT EXISTS branches (
    id text PRIMARY KEY, company_id text NOT NULL REFERENCES companies(id), name text NOT NULL, city text NOT NULL,
    revision integer NOT NULL DEFAULT 0, state jsonb NOT NULL
  );
  CREATE TABLE IF NOT EXISTS assets (
    branch_id text REFERENCES branches(id), id text NOT NULL, format text NOT NULL, bytes integer NOT NULL,
    purpose text NOT NULL, original_name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (branch_id, id)
  );
  CREATE TABLE IF NOT EXISTS requests (
    branch_id text REFERENCES branches(id), id uuid NOT NULL, fingerprint text NOT NULL, result jsonb NOT NULL,
    PRIMARY KEY (branch_id, id)
  );
  CREATE TABLE IF NOT EXISTS users (
    id text PRIMARY KEY,
    company_id text NOT NULL REFERENCES companies(id),
    branch_id text REFERENCES branches(id),
    username text NOT NULL UNIQUE,
    name text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin_empresa', 'encargado', 'cajero')),
    password_hash text NOT NULL,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    branch_id text NOT NULL REFERENCES branches(id),
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  ALTER TABLE branches ADD COLUMN IF NOT EXISTS seq integer NOT NULL DEFAULT 0;
  ALTER TABLE branches ADD COLUMN IF NOT EXISTS relational_migrated boolean NOT NULL DEFAULT false;

  CREATE TABLE IF NOT EXISTS products (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    id text NOT NULL,
    position integer NOT NULL DEFAULT 0,
    category text NOT NULL,
    name text NOT NULL,
    brand text NOT NULL,
    format text NOT NULL,
    barcode text NOT NULL,
    price integer NOT NULL,
    old integer NOT NULL DEFAULT 0,
    offer integer NOT NULL DEFAULT 0,
    offer_from text NOT NULL DEFAULT '',
    offer_to text NOT NULL DEFAULT '',
    min_stock integer NOT NULL DEFAULT 5,
    consult boolean NOT NULL DEFAULT false,
    price_type text NOT NULL DEFAULT 'simulado',
    image text NOT NULL DEFAULT '',
    source text NOT NULL DEFAULT '',
    PRIMARY KEY (branch_id, id)
  );

  CREATE TABLE IF NOT EXISTS lots (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id text NOT NULL,
    lot text NOT NULL,
    expiry text NOT NULL,
    qty integer NOT NULL,
    cost integer NOT NULL,
    PRIMARY KEY (branch_id, product_id, lot),
    FOREIGN KEY (branch_id, product_id) REFERENCES products(branch_id, id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS kardex_moves (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    id integer NOT NULL,
    at timestamptz NOT NULL,
    product_id text NOT NULL,
    lot text NOT NULL,
    type text NOT NULL,
    delta integer NOT NULL,
    ref text NOT NULL,
    cost integer NOT NULL,
    balance integer NOT NULL,
    PRIMARY KEY (branch_id, id)
  );

  CREATE TABLE IF NOT EXISTS purchases (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    ref text NOT NULL,
    at timestamptz NOT NULL,
    supplier text NOT NULL,
    invoice text NOT NULL DEFAULT '',
    qty integer NOT NULL,
    total integer NOT NULL,
    PRIMARY KEY (branch_id, ref)
  );

  CREATE TABLE IF NOT EXISTS purchase_items (
    id serial PRIMARY KEY,
    branch_id text NOT NULL,
    purchase_ref text NOT NULL,
    product_id text NOT NULL,
    product_name text NOT NULL,
    lot text NOT NULL,
    expiry text NOT NULL,
    qty integer NOT NULL,
    cost integer NOT NULL,
    total integer NOT NULL,
    FOREIGN KEY (branch_id, purchase_ref) REFERENCES purchases(branch_id, ref) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sales (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    ref text NOT NULL,
    at timestamptz NOT NULL,
    channel text NOT NULL,
    customer text NOT NULL,
    subtotal integer NOT NULL,
    discount integer NOT NULL,
    shipping integer NOT NULL,
    total integer NOT NULL,
    PRIMARY KEY (branch_id, ref)
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id serial PRIMARY KEY,
    branch_id text NOT NULL,
    sale_ref text NOT NULL,
    product_id text NOT NULL,
    product_name text NOT NULL,
    qty integer NOT NULL,
    price integer NOT NULL,
    FOREIGN KEY (branch_id, sale_ref) REFERENCES sales(branch_id, ref) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name text NOT NULL,
    PRIMARY KEY (branch_id, name)
  );

  CREATE TABLE IF NOT EXISTS customers (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    name text NOT NULL,
    doc text NOT NULL DEFAULT '',
    phone text NOT NULL DEFAULT '',
    PRIMARY KEY (branch_id, name)
  );

  CREATE TABLE IF NOT EXISTS rx_requests (
    branch_id text NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    id text NOT NULL,
    product_id text NOT NULL,
    qty integer NOT NULL,
    status text NOT NULL,
    origin text NOT NULL,
    PRIMARY KEY (branch_id, id)
  );

  CREATE TABLE IF NOT EXISTS branch_settings (
    branch_id text PRIMARY KEY REFERENCES branches(id) ON DELETE CASCADE,
    content jsonb NOT NULL
  );
