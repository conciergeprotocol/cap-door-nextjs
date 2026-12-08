import { Pool, type QueryResult } from 'pg'
import path from 'path'
import fs from 'fs'

type DbMode = 'postgres' | 'sqlite'
type SqliteDatabase = {
  pragma(value: string): void
  prepare(sql: string): {
    all(...params: unknown[]): unknown[]
    run(...params: unknown[]): { changes: number }
  }
  exec(sql: string): void
}

let pool: Pool | null = null
let sqliteDb: SqliteDatabase | null = null
let mode: DbMode | null = null
let sqliteLoadError: Error | null = null

function getMode(): DbMode {
  if (mode) return mode
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL
  mode = connectionString ? 'postgres' : 'sqlite'
  return mode
}

export function getPool(): Pool {
  if (getMode() === 'sqlite') {
    throw new Error('Cannot get pool in SQLite mode')
  }
  if (!pool) {
    const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL
    if (!connectionString) {
      throw new Error('DATABASE_URL or POSTGRES_URL is required for Postgres mode')
    }
    pool = new Pool({ connectionString, max: 10 })
  }
  return pool
}

async function loadSqlite(): Promise<SqliteDatabase> {
  if (sqliteLoadError) {
    throw sqliteLoadError
  }
  if (sqliteDb) {
    return sqliteDb
  }
  
  try {
    const Database = (await import('better-sqlite3')).default
    const dataDir = path.join(process.cwd(), 'data')
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true })
    }
    const dbPath = path.join(dataDir, 'harbor.sqlite')
    sqliteDb = new Database(dbPath) as SqliteDatabase
    sqliteDb.pragma('journal_mode = WAL')
    return sqliteDb
  } catch (err) {
    sqliteLoadError = err instanceof Error ? err : new Error('Failed to load SQLite')
    throw sqliteLoadError
  }
}

type QueryResultLike<T> = {
  rows: T[]
  rowCount: number | null
}

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<QueryResultLike<T>> {
  if (getMode() === 'postgres') {
    const pool = getPool()
    return pool.query<T>(text, params) as Promise<QueryResultLike<T>>
  }
  
  const db = await loadSqlite()
  const { sql: sqliteText, params: sqliteParams } = convertPgToSqliteWithParams(text, params)
  
  try {
    const isSelect = /^\s*(SELECT|WITH)/i.test(sqliteText)
    
    if (isSelect) {
      const stmt = db.prepare(sqliteText)
      const rows = (sqliteParams.length > 0 ? stmt.all(...sqliteParams) : stmt.all()) as T[]
      return { rows, rowCount: rows.length }
    } else {
      const stmt = db.prepare(sqliteText)
      const result = sqliteParams.length > 0 ? stmt.run(...sqliteParams) : stmt.run()
      return { rows: [], rowCount: result.changes }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('no such table')) {
      return { rows: [], rowCount: 0 }
    }
    throw err
  }
}

function convertPgToSqliteWithParams(text: string, params?: unknown[]): { sql: string; params: unknown[] } {
  let sql = text
  const newParams: unknown[] = []
  
  const matches = [...sql.matchAll(/\$(\d+)/g)]
  if (matches.length > 0 && params) {
    matches.sort((a, b) => a.index! - b.index!)
    for (const match of matches) {
      const paramIndex = parseInt(match[1], 10) - 1
      newParams.push(params[paramIndex])
    }
  }
  
  let idx = 1
  while (sql.includes(`$${idx}`)) {
    sql = sql.replaceAll(`$${idx}`, '?')
    idx++
  }
  
  sql = sql.replace(/SERIAL\s+PRIMARY\s+KEY/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT')
  sql = sql.replace(/DEFAULT\s+NOW\(\)/gi, "DEFAULT (datetime('now'))")
  sql = sql.replace(/NOW\(\)/gi, "datetime('now')")
  sql = sql.replace(/DECIMAL\s*\([^)]+\)/gi, 'REAL')
  sql = sql.replace(/TIMESTAMP/gi, 'TEXT')
  sql = sql.replace(/ON CONFLICT \((\w+)\) DO UPDATE SET/gi, 'ON CONFLICT($1) DO UPDATE SET')
  sql = sql.replace(/ILIKE/gi, 'LIKE')
  sql = sql.replace(/CREATE INDEX IF NOT EXISTS (\w+) ON (\w+)\(([^)]+)\) WHERE .*/gi, 
    'CREATE INDEX IF NOT EXISTS $1 ON $2($3)')
  
  return { sql, params: newParams.length > 0 ? newParams : (params || []) }
}

export const pgSchema = `
-- Products
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  base_price DECIMAL(10,2) NOT NULL,
  image_url TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Product variants (sizes)
CREATE TABLE IF NOT EXISTS variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  size TEXT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  sku TEXT UNIQUE,
  UNIQUE(product_id, size)
);

-- Policies/FAQ pages
CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  page_type TEXT NOT NULL DEFAULT 'policy',
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Demo customers
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Customer carts
CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  added_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(customer_id, variant_id)
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'pending',
  total DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP
);

-- Order items
CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  price DECIMAL(10,2) NOT NULL
);

-- Conversation logs for dashboard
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

-- Seed status tracking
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

export const sqliteSchema = `
-- Products
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  base_price REAL NOT NULL,
  image_url TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Product variants (sizes)
CREATE TABLE IF NOT EXISTS variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  size TEXT NOT NULL,
  price REAL NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  sku TEXT UNIQUE,
  UNIQUE(product_id, size)
);

-- Policies/FAQ pages
CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  page_type TEXT NOT NULL DEFAULT 'policy',
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Demo customers
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Customer carts
CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  added_at TEXT DEFAULT (datetime('now')),
  UNIQUE(customer_id, variant_id)
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'pending',
  total REAL NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  confirmed_at TEXT
);

-- Order items
CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  variant_id TEXT NOT NULL REFERENCES variants(id),
  product_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  price REAL NOT NULL
);

-- Conversation logs for dashboard
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  customer_id TEXT,
  question TEXT NOT NULL,
  answer TEXT,
  actions TEXT,
  pending_confirm TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Seed status tracking
CREATE TABLE IF NOT EXISTS seed_status (
  id TEXT PRIMARY KEY DEFAULT 'harbor_goods',
  seeded_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_stock ON variants(stock);
CREATE INDEX IF NOT EXISTS idx_cart_customer ON cart_items(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_customer ON conversations(customer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_created ON conversations(created_at);
`

export async function initSchema(): Promise<void> {
  if (getMode() === 'postgres') {
    await query(pgSchema)
  } else {
    const db = await loadSqlite()
    db.exec(sqliteSchema)
  }
}

export async function isSeeded(): Promise<boolean> {
  try {
    const result = await query<{ count: number }>('SELECT 1 as count FROM seed_status WHERE id = $1', ['harbor_goods'])
    return result.rows.length > 0
  } catch {
    return false
  }
}

export async function markSeeded(): Promise<void> {
  if (getMode() === 'postgres') {
    await query(
      'INSERT INTO seed_status (id) VALUES ($1) ON CONFLICT (id) DO UPDATE SET seeded_at = NOW()',
      ['harbor_goods']
    )
  } else {
    await query(
      "INSERT OR REPLACE INTO seed_status (id, seeded_at) VALUES (?, datetime('now'))",
      ['harbor_goods']
    )
  }
}

export function getDatabaseMode(): DbMode {
  return getMode()
}

export const schema = pgSchema
