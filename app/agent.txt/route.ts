import { getAgentTxt } from '@/lib/cap'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  return new Response(getAgentTxt(request), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  })
}
