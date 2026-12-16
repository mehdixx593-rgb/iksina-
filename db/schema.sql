-- Safe to run many times (everything is IF NOT EXISTS).
-- The login-session table ("session") is created automatically by the server.

CREATE TABLE IF NOT EXISTS admins (
  id            SERIAL PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_en      TEXT NOT NULL,
  name_am      TEXT,
  category     TEXT NOT NULL,
  availability TEXT NOT NULL CHECK (availability IN ('Available', 'Out of stock', 'Coming soon')),
  price        TEXT,
  desc_en      TEXT,
  desc_am      TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  status       TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published'))
);

-- Safe upgrades for databases created by earlier Iksina versions.
ALTER TABLE products ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE products ALTER COLUMN name_am DROP NOT NULL;
ALTER TABLE products ALTER COLUMN desc_en DROP NOT NULL;
ALTER TABLE products ALTER COLUMN desc_am DROP NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_status_check') THEN
    ALTER TABLE products ADD CONSTRAINT products_status_check CHECK (status IN ('draft', 'published'));
  END IF;
END $$;

-- position 0 = main (cover) photo
CREATE TABLE IF NOT EXISTS product_images (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  file_key   TEXT NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  widths     INTEGER[] NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_images_product_idx ON product_images (product_id, position);

CREATE TABLE IF NOT EXISTS inquiries (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  message    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
