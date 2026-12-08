import { NextResponse } from 'next/server'
import { accountForRequest } from '@/lib/cap'
import { query } from '@/lib/db'

export async function GET(request: Request) {
  const access = await accountForRequest(request)
  if (!access) {
    return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 })
  }

  const customerResult = await query<{ id: string; name: string; email: string }>(
    'SELECT id, name, email FROM customers WHERE id = $1',
    [access.account]
  )
  if (customerResult.rows.length === 0) {
    return NextResponse.json({ sub: access.account })
  }
  const customer = customerResult.rows[0]
  return NextResponse.json({
    sub: customer.id,
    name: customer.name,
    email: customer.email,
  })
}
