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
