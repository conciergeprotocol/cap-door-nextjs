import { handleCapRequest } from '@/lib/cap'

export const runtime = 'nodejs'
export const maxDuration = 300

export async function GET(request: Request) {
  return handleCapRequest(request)
}

export async function POST(request: Request) {
  return handleCapRequest(request)
}
