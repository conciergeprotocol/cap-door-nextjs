import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import crypto from 'crypto'
import path from 'path'

type CapDatabase = { prepare: (sql: string) => { get: (...params: unknown[]) => unknown } }
let capDb: CapDatabase | null = null

async function getCapDb(): Promise<CapDatabase> {
  if (capDb) return capDb
  const Database = (await import('better-sqlite3')).default
  const capDbPath = path.join(process.cwd(), 'data', 'cap.sqlite')
  capDb = new Database(capDbPath) as unknown as CapDatabase
  return capDb
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'No token provided' },
      { status: 401 }
    )
  }

  const token = authHeader.slice(7)
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')

  try {
    const db = await getCapDb()
    const grant = db?.prepare(`
      SELECT account FROM grants
      WHERE token_hash = ? AND kind = 'access'
    `).get(tokenHash) as { account: string } | undefined

    if (!grant) {
      return NextResponse.json(
        { error: 'Invalid or expired token' },
        { status: 401 }
      )
    }

    const account = grant.account
    
    const customerResult = await query<{ id: string; name: string; email: string }>(`
      SELECT id, name, email FROM customers WHERE id = $1
    `, [account])

    if (customerResult.rows.length === 0) {
      return NextResponse.json({ sub: account })
    }

    const customer = customerResult.rows[0]
    return NextResponse.json({
      sub: customer.id,
      name: customer.name,
      email: customer.email,
    })
  } catch (err) {
    console.error('Userinfo error:', err)
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    )
  }
}
