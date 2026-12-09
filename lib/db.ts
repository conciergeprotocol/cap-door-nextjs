import { Pool, type PoolClient, type QueryResult } from 'pg'

export type Sql = <T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[]
) => Promise<QueryResult<T>>

let pool: Pool | null = null

export function databaseUrl(): string {
  const value = process.env.DATABASE_URL
    || process.env.POSTGRES_URL
    || process.env.NETLIFY_DATABASE_URL
    || process.env.NETLIFY_DB_URL
  if (!value) {
    throw new Error('Set DATABASE_URL to a Postgres connection string.')
  }
  return value
}

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: databaseUrl(), max: 10 })
  }
  return pool
}

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params)
}

/** One connection, so FOR UPDATE locks are held until commit. */
export async function withTransaction<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
  const client: PoolClient = await getPool().connect()
  try {
    await client.query('BEGIN')
    const sql: Sql = (text, params) => client.query(text, params)
    const result = await fn(sql)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

const schema = `
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  base_price DECIMAL(10,2) NOT NULL,
  image_url TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  size TEXT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  sku TEXT UNIQUE,
  UNIQUE(product_id, size)
);

CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  page_type TEXT NOT NULL DEFAULT 'policy',
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  added_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(customer_id, variant_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'pending',
  total DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  price DECIMAL(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  customer_id TEXT,
  question TEXT NOT NULL,
  answer TEXT,
  actions TEXT,
  pending_confirm TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seed_status (
  id TEXT PRIMARY KEY DEFAULT 'harbor_goods',
  seeded_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_stock ON variants(stock) WHERE stock > 0;
CREATE INDEX IF NOT EXISTS idx_cart_customer ON cart_items(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_customer ON conversations(customer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_created ON conversations(created_at DESC);
`

export async function initSchema(): Promise<void> {
  await query(schema)
}

export async function isSeeded(): Promise<boolean> {
  const result = await query<{ count: number }>(
    'SELECT 1 as count FROM seed_status WHERE id = $1',
    ['harbor_goods']
  )
  return result.rows.length > 0
}

export async function markSeeded(): Promise<void> {
  await query(
    'INSERT INTO seed_status (id) VALUES ($1) ON CONFLICT (id) DO UPDATE SET seeded_at = NOW()',
    ['harbor_goods']
  )
}
