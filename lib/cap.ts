import { createOpenAI } from '@ai-sdk/openai'
import { getVercelOidcToken } from '@vercel/oidc'
import { createAnswer } from '@conciergeprotocol/agent'
import { createCapHandler, createKvStore, memoryKv } from '@conciergeprotocol/server'

type CapHandler = Awaited<ReturnType<typeof createCapHandler>>

let handlerPromise: Promise<CapHandler> | null = null
let initError: Error | null = null

function getDoorOrigin(request?: Request): string {
  if (process.env.PUBLIC_URL) {
    return process.env.PUBLIC_URL.replace(/\/$/, '')
  }
  
  if (request) {
    try {
      const url = new URL(request.url)
      const proto = request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')
      const host = request.headers.get('host') || url.host
      return `${proto}://${host}`
    } catch {
      // Fall through
    }
  }
  
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`
  }
  
  return 'http://localhost:3000'
}

function getSiteUrl(): string {
  if (process.env.SITE_URL) {
    try {
      const parsed = new URL(process.env.SITE_URL)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin
      }
    } catch {
      console.warn(`[CAP Door] SITE_URL "${process.env.SITE_URL}" is not a valid URL, using deployment URL`)
    }
  }
  
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`
  }
  
  return 'http://localhost:3000'
}

function getSiteName(): string {
  if (process.env.SITE_NAME) return process.env.SITE_NAME
  
  const siteUrl = getSiteUrl()
  try {
    return new URL(siteUrl).hostname.replace(/^www\./, '')
  } catch {
    return 'CAP Door'
  }
}

async function createModel() {
  const modelName = process.env.CAP_MODEL || 'anthropic/claude-sonnet-4.5'
  
  if (process.env.AI_GATEWAY_API_KEY) {
    return modelName
  }
  
  if (process.env.VERCEL) {
    try {
      const token = await getVercelOidcToken()
      if (token) {
        const gateway = createOpenAI({
          apiKey: token,
          baseURL: 'https://ai-gateway.vercel.sh/v1',
        })
        return gateway(modelName)
      }
    } catch (err) {
      console.warn('[CAP Door] Failed to get OIDC token:', err)
    }
  }
  
  if (process.env.VERCEL_OIDC_TOKEN) {
    const gateway = createOpenAI({
      apiKey: process.env.VERCEL_OIDC_TOKEN,
      baseURL: 'https://ai-gateway.vercel.sh/v1',
    })
    return gateway(modelName)
  }
  
  console.warn('[CAP Door] No AI Gateway authentication available. Set AI_GATEWAY_API_KEY for local development.')
  return modelName
}

async function initHandler(): Promise<CapHandler> {
  const siteUrl = getSiteUrl()
  const siteName = getSiteName()
  
  console.log(`[CAP Door] Initializing for ${siteName} (${siteUrl})`)
  
  const instructions = `You are the concierge for ${siteName}, the website at ${siteUrl}. Answer from the website. End each answer with the link to the page you used. When the site does not say, say so and link to ${siteUrl}.`

  const sources: Array<{ type: 'site' | 'llms'; url: string }> = [
    { type: 'site', url: siteUrl },
  ]
  
  const llmsTxtUrl = process.env.LLMS_TXT_URL
  if (llmsTxtUrl) {
    sources.push({ type: 'llms', url: llmsTxtUrl })
  }

  const model = await createModel()

  const answer = await createAnswer({
    model,
    instructions,
    sources,
    dailyTokens: Number(process.env.CAP_DAILY_TOKENS || 500_000),
  })

  const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (!databaseUrl && process.env.VERCEL) {
    console.warn('[CAP Door] DATABASE_URL not set. Using in-memory storage (messages lost between requests).')
  }

  return createCapHandler({
    agent: { name: siteName },
    answer,
    dailyLimit: Number(process.env.CAP_DAILY_LIMIT || 50),
    publicUrl: process.env.PUBLIC_URL || '',
    databaseUrl: databaseUrl || undefined,
    store: !databaseUrl && process.env.VERCEL ? createKvStore(memoryKv()) : undefined,
  })
}

async function getHandler(): Promise<CapHandler> {
  if (initError) {
    throw initError
  }
  if (!handlerPromise) {
    handlerPromise = initHandler().catch((err) => {
      initError = err
      handlerPromise = null
      throw err
    })
  }
  return handlerPromise
}

function errorResponse(message: string, status: number = 500): Response {
  return new Response(JSON.stringify({ error: { code: 'server_error', message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function handleCapRequest(request: Request): Promise<Response> {
  try {
    const handler = await getHandler()
    return handler.handle(request)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    console.error('[CAP Door] Request failed:', message)
    return errorResponse(message)
  }
}

export function getAgentTxt(request?: Request): string {
  const doorOrigin = getDoorOrigin(request)
  const siteName = getSiteName()
  const siteUrl = getSiteUrl()
  
  return [
    'Protocol: CAP/1.0',
    `Name: ${siteName}`,
    `CAP: ${doorOrigin}/cap/v1`,
    '',
    `Ask questions about ${siteUrl}. The agent answers from the published pages.`,
    '',
  ].join('\n')
}

export { getSiteName, getSiteUrl, getDoorOrigin }
