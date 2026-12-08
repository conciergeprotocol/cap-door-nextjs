import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import { getVercelOidcToken } from '@vercel/oidc'
import { createAnswer } from '@conciergeprotocol/agent'
import { createCapHandler, createKvStore, memoryKv } from '@conciergeprotocol/server'

type CapHandler = Awaited<ReturnType<typeof createCapHandler>>

let handlerPromise: Promise<CapHandler> | null = null
let initError: Error | null = null

const MODEL_NAME = process.env.CAP_MODEL || 'nvidia/nemotron-3.5-lightning-free'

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

async function getModelForRequest() {
  if (process.env.AI_GATEWAY_API_KEY) {
    return MODEL_NAME
  }
  
  let token: string | undefined
  
  if (process.env.VERCEL) {
    try {
      token = await getVercelOidcToken()
    } catch (err) {
      console.error('[CAP Door] Failed to get OIDC token:', err)
    }
  }
  
  if (!token && process.env.VERCEL_OIDC_TOKEN) {
    token = process.env.VERCEL_OIDC_TOKEN
  }
  
  if (token) {
    const gateway = createOpenAI({
      apiKey: token,
      baseURL: 'https://ai-gateway.vercel.sh/v1',
    })
    return gateway(MODEL_NAME)
  }
  
  console.warn('[CAP Door] No AI Gateway authentication. Set AI_GATEWAY_API_KEY for local dev.')
  return MODEL_NAME
}

function parseModelError(err: unknown): string {
  if (!(err instanceof Error)) return 'Model call failed'
  
  const msg = err.message || ''
  
  if (msg.includes('Free tier') || msg.includes('do not have access to this model')) {
    return `Model "${MODEL_NAME}" not available on free tier. Set CAP_MODEL to a free-tier model (see https://vercel.com/ai-gateway/models?freeTier=true)`
  }
  if (msg.includes('Invalid API key') || msg.includes('Unauthorized')) {
    return 'AI Gateway authentication failed. Check OIDC setup or AI_GATEWAY_API_KEY.'
  }
  if (msg.includes('rate limit') || msg.includes('Rate limit')) {
    return 'AI Gateway rate limit exceeded. Try again later.'
  }
  if (msg.includes('context_length') || msg.includes('maximum context')) {
    return 'Input too long for model context window.'
  }
  
  return msg.length > 200 ? msg.slice(0, 200) + '...' : msg
}

async function generateWithOidc(options: Parameters<typeof generateText>[0]) {
  const model = await getModelForRequest()
  
  console.log(`[CAP Door] Calling model: ${typeof model === 'string' ? model : MODEL_NAME}`)
  
  try {
    const result = await generateText({
      ...options,
      model,
    })
    return result
  } catch (err) {
    const safeMessage = parseModelError(err)
    console.error('[CAP Door] Model call failed:', err instanceof Error ? err.message : err)
    if (err instanceof Error && err.cause) {
      console.error('[CAP Door] Cause:', err.cause)
    }
    
    const wrappedError = new Error(safeMessage)
    wrappedError.cause = err
    throw wrappedError
  }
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

  console.log(`[CAP Door] Loading site content from ${siteUrl}...`)

  const answer = await createAnswer({
    model: MODEL_NAME,
    generate: generateWithOidc,
    instructions,
    sources,
    dailyTokens: Number(process.env.CAP_DAILY_TOKENS || 500_000),
    onError: (err: unknown) => {
      console.error('[CAP Door] Answer error:', err instanceof Error ? err.message : err)
      if (err instanceof Error && err.stack) {
        console.error('[CAP Door] Stack:', err.stack)
      }
    },
  } as Parameters<typeof createAnswer>[0])

  console.log(`[CAP Door] Site loaded successfully`)

  const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (!databaseUrl && process.env.VERCEL) {
    console.warn('[CAP Door] DATABASE_URL not set. Using in-memory storage.')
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
      console.error('[CAP Door] Init failed:', err instanceof Error ? err.message : err)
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
