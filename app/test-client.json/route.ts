import { NextResponse } from 'next/server'
import { headers } from 'next/headers'

/**
 * Test OAuth Client Metadata
 * 
 * This endpoint provides OAuth client metadata for testing the CAP device code flow.
 * In production, agents would have their own client IDs hosted at their own URLs.
 * 
 * This endpoint is intentionally available in production to demonstrate how 
 * OAuth client metadata documents work in the CAP protocol. It's a read-only
 * discovery endpoint that poses no security risk - it simply describes this
 * test client's configuration.
 * 
 * Usage: Start device code flow with client_id=<this-url>
 */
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
