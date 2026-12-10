import { NextResponse } from 'next/server'
import { getDoorOrigin } from '@/lib/cap'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export function GET(request: Request) {
  const base = getDoorOrigin(request)
  return NextResponse.json(
    {
      protocol_version: '1.0',
      organization: { name: 'Harbor Goods', domain: new URL(base).host },
      agent: {
        protocols: [
          {
            type: 'conciergeprotocol.org/cap',
            endpoint: `${base}/cap/v1`,
            description: 'Products, policies, orders, and returns',
          },
        ],
      },
      extensions: {
        'conciergeprotocol.org/cap': [{ version: '1' }],
      },
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  )
}
