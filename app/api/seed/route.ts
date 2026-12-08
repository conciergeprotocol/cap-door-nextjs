import { createHash, timingSafeEqual } from 'crypto'
import { ensureSeeded } from '@/lib/seed'

export const runtime = 'nodejs'

function allowed(request: Request): boolean {
  if (process.env.NODE_ENV !== 'production') return true
  const token = process.env.SEED_TOKEN
  if (!token) return false
  const given = request.headers.get('x-seed-token') || ''
  const left = createHash('sha256').update(given).digest()
  const right = createHash('sha256').update(token).digest()
  return timingSafeEqual(left, right)
}

async function seed(request: Request) {
  if (!allowed(request)) {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }
  try {
    return Response.json(await ensureSeeded())
  } catch (error) {
    console.error('Seed error:', error)
    return Response.json(
      { error: error instanceof Error ? error.message : 'Seed failed' },
      { status: 500 }
    )
  }
}

export function GET(request: Request) {
  return seed(request)
}

export function POST(request: Request) {
  return seed(request)
}
