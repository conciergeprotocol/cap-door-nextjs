import { ensureSeeded } from '@/lib/seed'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const result = await ensureSeeded()
    return Response.json(result)
  } catch (error) {
    console.error('Seed error:', error)
    return Response.json(
      { error: error instanceof Error ? error.message : 'Seed failed' },
      { status: 500 }
    )
  }
}

export async function POST() {
  return GET()
}
