import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return new Uint8Array(digest)
}

async function sameSecret(given: string, expected: string): Promise<boolean> {
  const left = await sha256(given)
  const right = await sha256(expected)
  let diff = 0
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i]
  return diff === 0
}

function basicPassword(request: NextRequest): string {
  const header = request.headers.get('authorization') || ''
  if (!header.startsWith('Basic ')) return ''
  const decoded = Buffer.from(header.slice(6), 'base64').toString()
  const split = decoded.indexOf(':')
  return split === -1 ? '' : decoded.slice(split + 1)
}

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/dashboard')) {
    const password = process.env.DASHBOARD_PASSWORD
    if (!password) {
      if (process.env.NODE_ENV === 'production') {
        return new NextResponse('Not found', { status: 404 })
      }
      return NextResponse.next()
    }
    if (!(await sameSecret(basicPassword(request), password))) {
      return new NextResponse('Sign in required', {
        status: 401,
        headers: { 'WWW-Authenticate': 'Basic realm="Dashboard"' },
      })
    }
  }

  const response = NextResponse.next()
  if (request.nextUrl.pathname === '/') {
    const proto = request.headers.get('x-forwarded-proto') || 'http'
    const host = request.headers.get('host') || 'localhost:3000'
    response.headers.set('Link', `<${proto}://${host}/agent.txt>; rel="agent"`)
  }
  return response
}

export const config = {
  matcher: ['/', '/dashboard', '/dashboard/:path*'],
}
