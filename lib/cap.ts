/**
 * Protocol wiring. Business behavior lives in business/.
 * The answer is built per request because the tools close over the signed-in account.
 */

import { generateText, gateway } from 'ai'
import { createAnswer } from '@conciergeprotocol/agent'
import { createCapHandler } from '@conciergeprotocol/server'
import { threadKind } from '@/business/intent'
import { instructions, site } from '@/business/site'
import { createTools, executeOrder, logConversation, type CatalogItem } from '@/business/tools'
import { ensureSeeded } from './seed'
import { query } from './db'
import { verifyPassword } from './passwords'

type CapHandler = Awaited<ReturnType<typeof createCapHandler>>

const DEFAULT_MODEL = 'anthropic/claude-haiku-5.5'
const FREE_TIER_MODEL = 'google/gemini-2.5-flash'

let handlerPromise: Promise<CapHandler> | null = null
let modelName = process.env.CAP_MODEL || DEFAULT_MODEL
const mayFallBack = !process.env.CAP_MODEL

export function getDoorOrigin(request?: Request): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '')

  if (request) {
    try {
      const url = new URL(request.url)
      const proto = request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')
      const host = request.headers.get('host') || url.host
      return `${proto}://${host}`
    } catch {
      // Fall through to the host environment.
    }
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return 'http://localhost:3000'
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
    const wait = Math.max(0, nextFreeAt - Date.now())
    nextFreeAt = Date.now() + wait + FREE_TIER_GAP_MS
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  })
  paceTail = ticket.then(() => undefined, () => undefined)
  return ticket
}

function rateLimitDelay(err: unknown): number | null {
  const message = err instanceof Error ? err.message : ''
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : ''
  if (name !== 'GatewayRateLimitError' && !/rate limit exceeded/i.test(message)) return null
  const match = message.match(/retry after (\d+)/i)
  const seconds = match ? Number(match[1]) : 60
  return Math.min(Math.max(seconds, 1), 70) * 1000
}

async function generate(options: Parameters<typeof generateText>[0]) {
  const run = (name: string) => generateText({ ...options, model: gateway(name), maxRetries: 0 })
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
      console.error(`[${site.name}] Model error (${modelName}):`, err instanceof Error ? err.message : err)
      throw err
    }
    console.warn(`[${site.name}] ${modelName} is rate limited. Waiting ${Math.round(delay / 1000)}s.`)
    await new Promise((resolve) => setTimeout(resolve, delay))
    try {
      return await once(modelName)
    } catch (again) {
      console.error(`[${site.name}] Model error (${modelName}):`, again instanceof Error ? again.message : again)
      if (rateLimitDelay(again) === null) throw again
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
  const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
  if (!databaseUrl) throw new Error('Set DATABASE_URL to a Postgres connection string.')

  await ensureSeeded()
  const baseUrl = getDoorOrigin()

  return createCapHandler({
    waitMs: 240_000,
    agent: {
      name: site.name,
      chat: `${baseUrl}/try`,
      oauth: `${baseUrl}/oauth`,
    },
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

      const session = createTools({
        account: input.account,
        scope: input.scope,
        baseUrl,
      })
      const answer = await createAnswer({
        model: modelName,
        generate,
        instructions: instructions(baseUrl),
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
    databaseUrl,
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
  try {
    const handler = await getHandler()
    const response = await handler.handle(request)
    const headers = new Headers(response.headers)
    headers.set('x-cap-model', modelName)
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
