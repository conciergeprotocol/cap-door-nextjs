import { handleCapRequest } from '@/lib/cap'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  return handleCapRequest(request)
}
