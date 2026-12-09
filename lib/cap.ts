/**
 * Protocol wiring. Business behavior lives in business/.
 * The answer is built per request because the tools close over the signed-in account.
 */

import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogle } from '@ai-sdk/google'
import { AsyncLocalStorage } from 'node:async_hooks'
import { generateText, gateway } from 'ai'
import { headers } from 'next/headers'
import { after } from 'next/server'
import { createAnswer } from '@conciergeprotocol/agent'
import { createCapHandler } from '@conciergeprotocol/server'
import { threadKind } from '@/business/intent'
import { instructions, site } from '@/business/site'
import { createTools, executeOrder, logConversation, type CatalogItem } from '@/business/tools'
import { ensureSeeded } from './seed'
import { databaseUrl, query } from './db'
import { modelSetupReply, versionedBase } from './netlify-gateway'
import { verifyPassword } from './passwords'

type CapHandler = Awaited<ReturnType<typeof createCapHandler>>

const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5'
const FREE_TIER_MODEL = 'google/gemini-2.5-flash'

let handlerPromise: Promise<CapHandler> | null = null
let modelName = process.env.CAP_MODEL || DEFAULT_MODEL
const mayFallBack = !process.env.CAP_MODEL

function firstHeader(value: string | null): string {
  return (value || '').split(',')[0].trim()
}

/** Used when this response has no host: an explicit URL, then the platform's own. */
export function envOrigin(): string {
  const pub = process.env.PUBLIC_URL?.replace(/\/$/, '')
  if (pub) return pub
  const netlify = process.env.URL || process.env.DEPLOY_PRIME_URL
  if (netlify) return netlify.replace(/\/$/, '')
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
}

function originFromRequest(request: Request): string | null {
  try {
    const url = new URL(request.url)
    const proto = firstHeader(request.headers.get('x-forwarded-proto')) || url.protocol.replace(':', '')
    const host = firstHeader(request.headers.get('x-forwarded-host'))
      || firstHeader(request.headers.get('host'))
      || url.host
    if (!host) return null
    return `${proto}://${host}`
  } catch {
    return null
  }
}

export function getDoorOrigin(request?: Request): string {
  if (request) return originFromRequest(request) || envOrigin()
  return envOrigin()
}

/** The host that served this request, so a new deploy does not inherit another domain. */
export async function doorOrigin(request?: Request): Promise<string> {
  if (request) {
    const fromRequest = originFromRequest(request)
    if (fromRequest) return fromRequest
  }
  try {
    const h = await headers()
    const host = firstHeader(h.get('x-forwarded-host')) || firstHeader(h.get('host'))
    if (host) {
      const proto = firstHeader(h.get('x-forwarded-proto'))
        || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https')
      return `${proto}://${host}`
    }
  } catch {
    // headers() throws outside a request.
  }
  return envOrigin()
}

function usesNetlifyGateway(): boolean {
  if (process.env.AI_GATEWAY_API_KEY) return false
  return Boolean(process.env.NETLIFY || process.env.NETLIFY_AI_GATEWAY_URL || process.env.ANTHROPIC_BASE_URL)
}

// Netlify's gateway serves claude-haiku-5-5. gemini-2.5-flash is not in that list,
// so a refused Haiku call falls back to the cheapest flash model they do serve.
function netlifyModelId(id: string): string {
  if (id === DEFAULT_MODEL) return 'claude-haiku-5-5'
  if (id === FREE_TIER_MODEL) return 'gemini-3.1-flash-lite'
  return id.includes('/') ? id.slice(id.indexOf('/') + 1) : id
}

function netlifyLanguageModel(id: string) {
  const name = netlifyModelId(id)
  if (name.startsWith('gemini')) {
    return createGoogle({
      apiKey: process.env.GEMINI_API_KEY || process.env.NETLIFY_AI_GATEWAY_KEY,
      baseURL: versionedBase(
        process.env.GOOGLE_GEMINI_BASE_URL || (process.env.NETLIFY ? process.env.NETLIFY_AI_GATEWAY_URL : undefined),
        'v1beta',
      ),
    })(name)
  }
  return createAnthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || process.env.NETLIFY_AI_GATEWAY_KEY,
    baseURL: versionedBase(
      process.env.ANTHROPIC_BASE_URL || (process.env.NETLIFY ? process.env.NETLIFY_AI_GATEWAY_URL : undefined),
      'v1',
    ),
  })(name)
}

function languageModel(id: string) {
  return usesNetlifyGateway() ? netlifyLanguageModel(id) : gateway(id)
}

export function activeModelId(): string {
  return usesNetlifyGateway() ? netlifyModelId(modelName) : modelName
}

function refused(err: unknown): boolean {
  const message = err instanceof Error ? err.message : ''
  return /free tier|do not have access to this model/i.test(message)
}

// The free Gemini key allows 5 requests a minute. One answer used to spend
// several of those on tool calls, so a single question, or a few at once, failed.
const FREE_TIER_GAP_MS = 13_000
let paceTail: Promise<void> = Promise.resolve()
let nextFreeAt = 0

function paceFreeTier(): Promise<void> {
  const ticket = paceTail.then(async () => {
    const wait = Math.min(Math.max(0, nextFreeAt - Date.now()), Math.max(0, netlifyRoom() - 8_000))
    nextFreeAt = Date.now() + wait + FREE_TIER_GAP_MS
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  })
  paceTail = ticket.then(() => undefined, () => undefined)
  return ticket
}

// Netlify kills a function at 60s. Stay under that so the answer is in the
// response instead of a 202 whose work dies with the invocation.
const NETLIFY_BUDGET_MS = 45_000
const requestStarted = new AsyncLocalStorage<number>()

function netlifyRoom(): number {
  if (!process.env.NETLIFY) return Number.POSITIVE_INFINITY
  const start = requestStarted.getStore() ?? Date.now()
  return Math.max(0, start + NETLIFY_BUDGET_MS - Date.now())
}

function rateLimitDelay(err: unknown): number | null {
  const message = err instanceof Error ? err.message : ''
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : ''
  if (name !== 'GatewayRateLimitError' && !/rate limit exceeded/i.test(message)) return null
  const match = message.match(/retry after (\d+)/i)
  const seconds = match ? Number(match[1]) : 60
  const asked = Math.min(Math.max(seconds, 1), 70) * 1000
  if (!process.env.NETLIFY) return asked
  const room = netlifyRoom() - 8_000
  if (room < 1_000) return 0
  return Math.min(asked, room)
}

function trackBackground(work: Promise<unknown>): Promise<unknown> {
  if (!process.env.NETLIFY) return work
  try {
    after(async () => { await work })
  } catch {
    // after() is only available inside a request. The answer is still awaited.
  }
  return work
}

async function generate(options: Parameters<typeof generateText>[0]) {
  const run = (name: string) => trackBackground(generateText({
    ...options,
    model: languageModel(name),
    maxRetries: 0,
    ...(process.env.NETLIFY ? { maxOutputTokens: 600 } : {}),
  }))
  const once = async (name: string) => {
    if (name === FREE_TIER_MODEL) await paceFreeTier()
    return run(name)
  }

  try {
    try {
      return await once(modelName)
    } catch (err) {
      if (mayFallBack && modelName !== FREE_TIER_MODEL && refused(err)) {
        console.warn(`[${site.name}] ${modelName} is not on this key. Using ${FREE_TIER_MODEL}.`)
        modelName = FREE_TIER_MODEL
        return await once(modelName)
      }
      throw err
    }
  } catch (err) {
    const delay = rateLimitDelay(err)
    if (delay === null) {
      const detail = err instanceof Error ? err.message : String(err || '')
      console.error(`[${site.name}] Model error (${modelName}):`, detail)
      return { text: modelSetupReply(detail) } as Awaited<ReturnType<typeof generateText>>
    }
    if (delay === 0) {
      return { text: 'The door is busy right now. Ask again in a minute.' } as Awaited<ReturnType<typeof generateText>>
    }
    console.warn(`[${site.name}] ${modelName} is rate limited. Waiting ${Math.round(delay / 1000)}s.`)
    await new Promise((resolve) => setTimeout(resolve, delay))
    try {
      return await once(modelName)
    } catch (again) {
      const detail = again instanceof Error ? again.message : String(again || '')
      console.error(`[${site.name}] Model error (${modelName}):`, detail)
      if (rateLimitDelay(again) === null) {
        return { text: modelSetupReply(detail) } as Awaited<ReturnType<typeof generateText>>
      }
      return { text: 'The door is busy right now. Ask again in a minute.' } as Awaited<ReturnType<typeof generateText>>
    }
  }
}

function dedupeItems(items: CatalogItem[]): CatalogItem[] {
  const seen = new Map<string, CatalogItem>()
  for (const item of items) {
    if (!seen.has(item.id)) seen.set(item.id, item)
    if (seen.size >= 4) break
  }
  return [...seen.values()]
}

async function initHandler(): Promise<CapHandler> {
  const postgresUrl = databaseUrl()

  await ensureSeeded()

  return createCapHandler({
    // Finish in this response. On Netlify the platform ends the function at
    // 60s, so a later 202 would leave the poll on "working".
    waitMs: process.env.NETLIFY ? 48_000 : 240_000,
    agent: { name: site.name },
    answer: async (input) => {
      const kind = threadKind(input.message, input.history)
      if (kind !== 'public' && !input.account) {
        return { error: { code: 'login_required', message: `Sign in to ${site.name} to use your account.` } }
      }
      if (kind === 'write' && input.scope !== 'write') {
        return {
          error: {
            code: 'write_required',
            message: 'This login can read the account but not change it. Sign in again and allow changes.',
          },
        }
      }

      const origin = await doorOrigin()
      const session = createTools({
        account: input.account,
        scope: input.scope,
        baseUrl: origin,
      })
      const answer = await createAnswer({
        model: activeModelId(),
        generate,
        instructions: instructions(origin),
        tools: session.tools,
        executeWrites: input.scope === 'write',
        dailyTokens: Number(process.env.CAP_DAILY_TOKENS || 500_000),
      } as Parameters<typeof createAnswer>[0] & { generate: typeof generateText })

      try {
        const result = await answer(input)
        const held = session.held()
        const wantItems = input.accept?.includes('items')
        const items = wantItems ? dedupeItems(session.items()) : []
        const reply = 'reply' in result ? result.reply : undefined
        await logConversation({
          agentId: input.caller,
          customerId: input.account,
          question: input.message,
          answer: reply,
        }).catch((err) => console.error(`[${site.name}] Log failed:`, err))
        if ('error' in result) return result
        if (held) {
          return {
            reply: result.reply || held.summary,
            confirm: held,
            ...(items.length ? { items, as_of: new Date().toISOString() } : {}),
          }
        }
        if (items.length) {
          return { ...result, items, as_of: new Date().toISOString() }
        }
        return result
      } finally {
        await answer.close()
      }
    },
    login: async ({ username, password }) => {
      const result = await query<{ id: string; password_hash: string }>(`
        SELECT id, password_hash FROM customers
        WHERE email = $1 OR id = $1
      `, [username])
      const customer = result.rows[0]
      if (!customer || !verifyPassword(password, customer.password_hash)) return null
      return customer.id
    },
    write: true,
    act: async ({ account, authorization_details }) => {
      const details = (Array.isArray(authorization_details) ? authorization_details[0] : authorization_details) as { type?: string }
      if (details?.type !== 'purchase') return { error: { message: 'Unknown action type' } }
      const result = await executeOrder(account)
      if ('error' in result) return { error: { message: result.error } }
      return { message: `Order ${result.orderId} placed. Total: ${result.total}` }
    },
    dailyLimit: Number(process.env.CAP_DAILY_LIMIT || 100),
    publicUrl: process.env.PUBLIC_URL || '',
    databaseUrl: postgresUrl,
    hint: site.demoHint,
    allowHttpClients: !process.env.VERCEL,
  })
}

async function getHandler(): Promise<CapHandler> {
  if (!handlerPromise) {
    handlerPromise = initHandler().catch((err) => {
      handlerPromise = null
      throw err
    })
  }
  return handlerPromise
}

export async function handleCapRequest(request: Request): Promise<Response> {
  return requestStarted.run(Date.now(), () => handleCapRequestNow(request))
}

async function handleCapRequestNow(request: Request): Promise<Response> {
  try {
    const handler = await getHandler()
    const response = await handler.handle(request)
    const headers = new Headers(response.headers)
    headers.set('x-cap-model', activeModelId())
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    console.error(`[${site.name}] Request failed:`, message)
    return new Response(JSON.stringify({ error: { code: 'server_error', message } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

export async function accountForRequest(request: Request) {
  const handler = await getHandler()
  return handler.accountFor(request)
}

export function getAgentTxt(request?: Request): string {
  const doorOrigin = getDoorOrigin(request)
  return [
    'Protocol: CAP/1.0',
    `Name: ${site.name}`,
    'Ask: This site\'s agent answers questions for the company. POST your question to the CAP URL plus /messages, as JSON {"message": "..."}, with headers CAP-Version: 1.0 and CAP-From: agent:{your-id}. If you can only open URLs, open the CAP URL. If the reply is 202, see Spec.',
    `Chat: ${doorOrigin}/try`,
    `CAP: ${doorOrigin}/cap/v1`,
    `OAuth: ${doorOrigin}/oauth`,
    'Spec: https://conciergeprotocol.org/cap.txt',
    '',
  ].join('\n')
}
