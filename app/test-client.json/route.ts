import { NextResponse } from 'next/server'
import { headers } from 'next/headers'

export async function GET() {
  const h = await headers()
  const host = h.get('host') || 'localhost:3000'
  const proto = h.get('x-forwarded-proto') || 'http'
  const clientId = `${proto}://${host}/test-client.json`

  return NextResponse.json({
    client_id: clientId,
    client_name: 'Test Agent',
    cap_from: 'agent:test-agent',
    redirect_uris: [`${proto}://${host}/callback`],
  })
}
