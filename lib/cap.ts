/**
 * Harbor Goods CAP Door
 * 
 * Implements the three CAP pillars: Ask, Sign in, Act
 */

import { createOpenAI } from '@ai-sdk/openai'
import { generateText, type LanguageModel } from 'ai'
import { getVercelOidcToken } from '@vercel/oidc'
import { createAnswer } from '@conciergeprotocol/agent'
import { createCapHandler } from '@conciergeprotocol/server'
import { createTools, executeOrder, logConversation } from '@/business/tools'
import { ensureSeeded } from './seed'
import { query } from './db'
import crypto from 'crypto'

type CapHandler = Awaited<ReturnType<typeof createCapHandler>>

let handlerPromise: Promise<CapHandler> | null = null
let initError: Error | null = null

const MODEL_NAME = process.env.CAP_MODEL || 'nvidia/nemotron-3.5-lightning-free'
const SITE_NAME = 'Harbor Goods'
const MOCK_MODE = process.env.CAP_MOCK_MODE === '1'

export function getDoorOrigin(request?: Request): string {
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

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex')
}

async function getModelForRequest(): Promise<LanguageModel | null> {
  if (process.env.AI_GATEWAY_API_KEY) {
    const gateway = createOpenAI({
      apiKey: process.env.AI_GATEWAY_API_KEY,
      baseURL: 'https://ai-gateway.vercel.sh/v1',
    })
    return gateway(MODEL_NAME)
  }
  
  let token: string | undefined
  
  if (process.env.VERCEL) {
    try {
      token = await getVercelOidcToken()
    } catch (err) {
      console.error('[Harbor Goods] Failed to get OIDC token:', err)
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
  
  console.warn('[Harbor Goods] No AI Gateway authentication. Set AI_GATEWAY_API_KEY for local dev.')
  return null
}

function parseModelError(err: unknown): string {
  if (!(err instanceof Error)) return 'Model call failed'
  
  const msg = err.message || ''
  
  if (msg.includes('Free tier') || msg.includes('do not have access to this model')) {
    return `Model "${MODEL_NAME}" not available on free tier. Set CAP_MODEL to a free-tier model.`
  }
  if (msg.includes('Invalid API key') || msg.includes('Unauthorized')) {
    return 'AI Gateway authentication failed.'
  }
  if (msg.includes('rate limit') || msg.includes('Rate limit')) {
    return 'Rate limit exceeded. Try again later.'
  }
  
  return msg.length > 150 ? msg.slice(0, 150) + '...' : msg
}

type MockToolCall = {
  toolName: string
  args: Record<string, unknown>
}

function getMockResponse(message: string, tools: Record<string, unknown>): { text: string; toolCalls?: MockToolCall[] } | null {
  const lowerMsg = message.toLowerCase()
  
  // Order-related questions
  if (lowerMsg.includes('order') || lowerMsg.includes('where is my') || lowerMsg.includes('my order')) {
    if ('get_my_orders' in tools) {
      return { text: '', toolCalls: [{ toolName: 'get_my_orders', args: {} }] }
    }
    // Tool not available - this will trigger login_required from createAnswer
    return { text: 'To view your orders, you need to sign in first.', toolCalls: [{ toolName: 'get_my_orders', args: {} }] }
  }
  
  // Cart-related questions
  if (lowerMsg.includes('cart') || lowerMsg.includes('what\'s in my')) {
    if ('get_cart' in tools) {
      return { text: '', toolCalls: [{ toolName: 'get_cart', args: {} }] }
    }
    return { text: 'To view your cart, you need to sign in first.', toolCalls: [{ toolName: 'get_cart', args: {} }] }
  }
  
  // Add to cart and checkout
  if ((lowerMsg.includes('add') && lowerMsg.includes('cart')) || lowerMsg.includes('check out') || lowerMsg.includes('checkout')) {
    const toolCalls: MockToolCall[] = []
    
    // Try to extract product
    const productMatch = lowerMsg.match(/trail runner pro|cloud stride|summit hiker|everyday trainer/i)
    const productId = productMatch 
      ? productMatch[0].toLowerCase().replace(/\s+/g, '-')
      : 'trail-runner-pro'
    
    // Extract size if mentioned
    const sizeMatch = lowerMsg.match(/size\s*(\d+|xs|s|m|l|xl)/i)
    const size = sizeMatch ? sizeMatch[1].toUpperCase() : '10'
    
    if ('add_to_cart' in tools) {
      toolCalls.push({ toolName: 'add_to_cart', args: { productId, size, quantity: 1 } })
    }
    
    if (lowerMsg.includes('check out') || lowerMsg.includes('checkout')) {
      if ('place_order' in tools) {
        toolCalls.push({ toolName: 'place_order', args: {} })
      }
    }
    
    if (toolCalls.length > 0) {
      return { text: '', toolCalls }
    }
    return { text: 'To add items to your cart and check out, you need to sign in first.', toolCalls: [{ toolName: 'add_to_cart', args: { productId, size } }] }
  }
  
  // Product search
  if (lowerMsg.includes('show me') || lowerMsg.includes('search') || lowerMsg.includes('find')) {
    return { text: '', toolCalls: [{ toolName: 'search_products', args: { query: message } }] }
  }
  
  // Policy questions
  if (lowerMsg.includes('shipping') || lowerMsg.includes('return') || lowerMsg.includes('warranty') || lowerMsg.includes('faq')) {
    const policyType = lowerMsg.includes('shipping') ? 'shipping' 
      : lowerMsg.includes('return') ? 'returns'
      : lowerMsg.includes('warranty') ? 'warranty'
      : 'faq'
    return { text: '', toolCalls: [{ toolName: 'get_policy', args: { type: policyType } }] }
  }
  
  return null
}

async function generateWithOidc(options: Parameters<typeof generateText>[0]) {
  // In mock mode, return scripted responses
  if (MOCK_MODE) {
    console.log('[Harbor Goods] Mock mode enabled - using scripted responses')
    const prompt = typeof options.prompt === 'string' ? options.prompt : ''
    const tools = options.tools || {}
    
    const mockResponse = getMockResponse(prompt, tools)
    if (mockResponse) {
      return {
        text: mockResponse.text,
        toolCalls: mockResponse.toolCalls?.map(tc => ({
          type: 'tool-call' as const,
          toolCallId: `mock-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          toolName: tc.toolName,
          args: tc.args,
        })) || [],
        toolResults: [],
        finishReason: 'tool-calls' as const,
        usage: { promptTokens: 0, completionTokens: 0 },
        warnings: [],
        rawCall: { rawPrompt: prompt, rawSettings: {} },
        logprobs: undefined,
        request: {},
        response: { id: 'mock', timestamp: new Date(), modelId: 'mock' },
        experimental_providerMetadata: undefined,
        steps: [],
        responseMessages: [],
      }
    }
    
    // Default response
    return {
      text: 'I can help you with products, policies, orders, and cart. What would you like to know?',
      toolCalls: [],
      toolResults: [],
      finishReason: 'stop' as const,
      usage: { promptTokens: 0, completionTokens: 0 },
      warnings: [],
      rawCall: { rawPrompt: prompt, rawSettings: {} },
      logprobs: undefined,
      request: {},
      response: { id: 'mock', timestamp: new Date(), modelId: 'mock' },
      experimental_providerMetadata: undefined,
      steps: [],
      responseMessages: [],
    }
  }

  const model = await getModelForRequest()
  
  if (!model) {
    throw new Error('AI Gateway authentication required. Set AI_GATEWAY_API_KEY or deploy to Vercel.')
  }
  
  try {
    const result = await generateText({
      ...options,
      model,
    })
    return result
  } catch (err) {
    const safeMessage = parseModelError(err)
    console.error('[Harbor Goods] Model error:', err instanceof Error ? err.message : err)
    
    const wrappedError = new Error(safeMessage)
    wrappedError.cause = err
    throw wrappedError
  }
}

async function initHandler(): Promise<CapHandler> {
  const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || ''

  await ensureSeeded()

  const baseUrl = getDoorOrigin()
  
  const instructions = `You are the concierge for Harbor Goods, an outdoor gear store.

CAPABILITIES:
- Search products by name, category, price, size, and stock
- Look up store policies (shipping, returns, warranty, FAQ)
- For signed-in customers: view orders, manage cart, place orders

ACCOUNT ACCESS:
When a customer asks about their orders, cart, or wants to perform account actions:
- Simply try to use the account tools (get_my_orders, get_cart, add_to_cart, place_order)
- The system will automatically prompt them to sign in if needed
- NEVER describe any sign-in UI, buttons, links, or instructions
- NEVER tell users to "click" anything or navigate anywhere to sign in
- Just attempt the action - the protocol handles authentication

RULES:
- Always include a link to the relevant page in your answer
- When showing products, mention price, size options, and stock status
- Never invent prices, stock, or order information
- For orders requiring confirmation, explain what will happen when confirmed
- Do NOT describe any sign-in flow or UI elements

SITE: ${baseUrl}`

  const answer = await createAnswer({
    model: MODEL_NAME,
    generate: generateWithOidc,
    instructions,
    tools: {},
    dailyTokens: Number(process.env.CAP_DAILY_TOKENS || 500_000),
    onError: (err: unknown) => {
      console.error('[Harbor Goods] Answer error:', err instanceof Error ? err.message : err)
    },
  } as Parameters<typeof createAnswer>[0])

  type CollectedItem = {
    type: string
    title: string
    url: string
    image?: string
    price?: string
    size?: string
    stock?: string
    description?: string
    productId?: string
  }

  const customAnswer = async (input: {
    message: string
    context?: Record<string, unknown>
    history?: Array<{ message: string; reply?: string | null }>
    account: string | null
    scope: 'read' | 'write' | null
    caller: string
    accept?: string[]
  }) => {
    const wantItems = input.accept?.includes('items')
    const collectedItems: CollectedItem[] = []

    // In mock mode, detect account-related questions and return login_required if not signed in
    if (MOCK_MODE) {
      const lowerMsg = input.message.toLowerCase()
      const needsLogin = (
        lowerMsg.includes('order') ||
        lowerMsg.includes('cart') ||
        (lowerMsg.includes('add') && lowerMsg.includes('cart')) ||
        lowerMsg.includes('checkout') ||
        lowerMsg.includes('check out')
      )
      
      if (needsLogin && !input.account) {
        return {
          error: {
            code: 'login_required' as const,
            message: 'Sign in to access your account.',
          },
        }
      }
      
      // For signed-in users with write operations, check scope
      const needsWrite = (
        (lowerMsg.includes('add') && lowerMsg.includes('cart')) ||
        lowerMsg.includes('checkout') ||
        lowerMsg.includes('check out') ||
        lowerMsg.includes('place') ||
        lowerMsg.includes('buy')
      )
      
      // Check if scope includes write - the CAP server normalizes scope to 'read' or 'write'
      const hasWriteScope = input.scope === 'write'
      console.log('[Harbor Goods] Mock mode scope check:', { scope: input.scope, needsWrite, hasWriteScope })
      if (needsWrite && !hasWriteScope) {
        return {
          error: {
            code: 'write_required' as const,
            message: 'Write access required to perform this action.',
          },
        }
      }
      
      // For signed-in users, execute tools directly in mock mode
      if (input.account) {
        const mockTools = createTools({
          account: input.account,
          scope: input.scope,
          baseUrl,
        })
        
        // Handle order queries
        if (lowerMsg.includes('order') && mockTools.get_my_orders) {
          const orderTool = mockTools.get_my_orders as unknown as { execute: () => Promise<string> }
          try {
            const result = await orderTool.execute()
            const data = JSON.parse(result)
            if (data.orders && data.orders.length > 0) {
              const orderList = data.orders.map((o: { id: string; status: string; total: string; date: string; items: Array<{ name: string; quantity: number; size: string }> }) => 
                `- **${o.id}** (${o.status}, ${o.date}): ${o.items.map((i: { name: string; quantity: number; size: string }) => `${i.name} (${i.size}) x${i.quantity}`).join(', ')} - Total: ${o.total}`
              ).join('\n')
              return { reply: `Here are your orders:\n${orderList}` }
            }
            return { reply: data.message || 'You have no orders yet.' }
          } catch (err) {
            console.error('[Harbor Goods] Mock order fetch failed:', err)
            return { reply: 'I had trouble fetching your orders. Please try again.' }
          }
        }
        
        // Handle add to cart + checkout - return a confirmation
        // The CAP server's hold() function will create the real confirmation
        if ((lowerMsg.includes('add') && lowerMsg.includes('cart')) || 
            lowerMsg.includes('checkout') || lowerMsg.includes('check out')) {
          // Extract product name
          const productMatch = lowerMsg.match(/trail runner pro|cloud stride|summit hiker|everyday trainer/i)
          const productName = productMatch ? productMatch[0] : 'Trail Runner Pro'
          const sizeMatch = lowerMsg.match(/size\s*(\d+|xs|s|m|l|xl)/i)
          const size = sizeMatch ? sizeMatch[1].toUpperCase() : '10'
          
          // Return confirm object - the CAP server will generate the real confirmation ID
          return {
            reply: `I'll add the ${productName} (size ${size}) to your cart and proceed to checkout.`,
            confirm: {
              summary: `Purchase ${productName} (size ${size}) from Harbor Goods for $159.00.`,
              authorization_details: [{
                type: 'purchase',
                merchant: 'Harbor Goods',
                items: [{ name: productName, options: { size }, quantity: 1, unit_price: '159.00' }],
                total: '159.00',
                currency: 'USD',
              }],
            },
          }
        }
        
        // Handle cart queries
        const cartTool = (mockTools as Record<string, unknown>).get_cart
        if (lowerMsg.includes('cart') && !lowerMsg.includes('add') && cartTool) {
          const cartToolTyped = cartTool as unknown as { execute: () => Promise<string> }
          try {
            const result = await cartToolTyped.execute()
            const cart = JSON.parse(result)
            if (cart.items && cart.items.length > 0) {
              const itemList = cart.items.map((i: { name: string; size: string; quantity: number; price: string }) => 
                `- ${i.name} (${i.size}) x${i.quantity} - ${i.price}`
              ).join('\n')
              return { reply: `Your cart:\n\n${itemList}\n\nTotal: ${cart.total}` }
            }
            return { reply: 'Your cart is empty.' }
          } catch (err) {
            console.error('[Harbor Goods] Mock cart fetch failed:', err)
            return { reply: 'I had trouble fetching your cart. Please try again.' }
          }
        }
      }
    }

    const tools = createTools({
      account: input.account,
      scope: input.scope,
      baseUrl,
    })

    const cleanTools: Record<string, unknown> = {}
    for (const [name, t] of Object.entries(tools)) {
      if (t) {
        if (typeof t === 'object' && 'write' in t && t.write === true && 'tool' in t) {
          cleanTools[name] = t
        } else if (wantItems && typeof t === 'object' && 'execute' in t) {
          const originalTool = t as { execute: (...args: unknown[]) => Promise<unknown>; description?: string; inputSchema?: unknown }
          cleanTools[name] = {
            ...originalTool,
            execute: async (...args: unknown[]) => {
              const result = await originalTool.execute(...args)
              if (typeof result === 'string') {
                try {
                  const parsed = JSON.parse(result)
                  if (parsed.items && Array.isArray(parsed.items)) {
                    for (const item of parsed.items) {
                      if (item.type && item.title && item.url) {
                        const productId = extractProductId(item.url)
                        collectedItems.push({ ...item, productId })
                      }
                    }
                  }
                } catch {
                  // Not JSON, that's fine
                }
              }
              return result
            },
          }
        } else {
          cleanTools[name] = t
        }
      }
    }

    const customizedAnswer = await createAnswer({
      model: MODEL_NAME,
      generate: generateWithOidc,
      instructions,
      tools: cleanTools,
      executeWrites: input.scope === 'write',
      dailyTokens: Number(process.env.CAP_DAILY_TOKENS || 500_000),
      onError: (err: unknown) => {
        console.error('[Harbor Goods] Answer error:', err instanceof Error ? err.message : err)
      },
    } as Parameters<typeof createAnswer>[0])

    const result = await customizedAnswer(input)
    await customizedAnswer.close()

    await logConversation({
      agentId: input.caller,
      customerId: input.account,
      question: input.message,
      answer: 'reply' in result ? result.reply : undefined,
    }).catch(console.error)

    if ('reply' in result && wantItems && collectedItems.length > 0) {
      const dedupedItems = dedupeAndCompleteItems(collectedItems)
      if (dedupedItems.length > 0) {
        return {
          ...result,
          items: dedupedItems,
          as_of: new Date().toISOString(),
        }
      }
    }

    return result
  }

  function extractProductId(url: string): string | undefined {
    try {
      const parsed = new URL(url, baseUrl)
      const match = parsed.pathname.match(/\/products\/([^/?]+)/)
      return match?.[1]
    } catch {
      return undefined
    }
  }

  function dedupeAndCompleteItems(items: CollectedItem[]): CollectedItem[] {
    const seen = new Map<string, CollectedItem>()
    
    for (const item of items) {
      const key = item.productId || item.url
      const existing = seen.get(key)
      
      if (!existing) {
        seen.set(key, item)
      } else {
        const merged: CollectedItem = { ...existing }
        if (item.image && !merged.image) merged.image = item.image
        if (item.price && !merged.price) merged.price = item.price
        if (item.stock && !merged.stock) merged.stock = item.stock
        if (item.size && !merged.size) merged.size = item.size
        if (item.description && !merged.description) merged.description = item.description
        seen.set(key, merged)
      }
    }
    
    const result: CollectedItem[] = []
    for (const item of seen.values()) {
      if (item.image && item.price) {
        const { productId, ...cleanItem } = item
        result.push(cleanItem)
      }
      if (result.length >= 4) break
    }
    
    return result
  }

  return createCapHandler({
    agent: {
      name: SITE_NAME,
      chat: `${baseUrl}/try`,
      oauth: `${baseUrl}/oauth`,
    },
    answer: customAnswer,
    login: async ({ username, password }) => {
      const hashedPassword = hashPassword(password)
      const result = await query<{ id: string }>(`
        SELECT id FROM customers 
        WHERE (email = $1 OR id = $1) AND password_hash = $2
      `, [username, hashedPassword])
      return result.rows[0]?.id || null
    },
    write: true,
    act: async ({ account, authorization_details }) => {
      // authorization_details can be an array or a single object
      const detailsArray = Array.isArray(authorization_details) ? authorization_details : [authorization_details]
      const details = detailsArray[0] as { type?: string; total?: string; merchant?: string }
      if (details?.type === 'purchase') {
        // In mock mode, return a mock successful order
        if (MOCK_MODE) {
          const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`
          const total = details.total || '$159.00'
          return { message: `Order ${orderId} placed successfully. Total: $${total}` }
        }
        const result = await executeOrder(account)
        if ('error' in result) {
          return { error: { message: result.error } }
        }
        return { message: `Order ${result.orderId} placed successfully. Total: ${result.total}` }
      }
      return { error: { message: 'Unknown action type' } }
    },
    dailyLimit: Number(process.env.CAP_DAILY_LIMIT || 100),
    publicUrl: process.env.PUBLIC_URL || '',
    databaseUrl,
    hint: 'Demo accounts: alex/alex or jordan/jordan',
    allowHttpClients: !process.env.VERCEL,
  })
}

async function getHandler(): Promise<CapHandler> {
  if (initError) {
    throw initError
  }
  if (!handlerPromise) {
    handlerPromise = initHandler().catch((err) => {
      console.error('[Harbor Goods] Init failed:', err instanceof Error ? err.message : err)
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
    console.error('[Harbor Goods] Request failed:', message)
    return errorResponse(message)
  }
}

export function getAgentTxt(request?: Request): string {
  const doorOrigin = getDoorOrigin(request)
  
  return [
    'Protocol: CAP/1.0',
    `Name: ${SITE_NAME}`,
    `Ask: This site's agent answers questions for the company. POST your question to the CAP URL plus /messages, as JSON {"message": "..."}, with headers CAP-Version: 1.0 and CAP-From: agent:{your-id}.`,
    `Chat: ${doorOrigin}/try`,
    `CAP: ${doorOrigin}/cap/v1`,
    `OAuth: ${doorOrigin}/oauth`,
    'Spec: https://conciergeprotocol.org/cap.txt',
    '',
  ].join('\n')
}

export function getSiteName(): string {
  return SITE_NAME
}

export function getSiteUrl(): string {
  return getDoorOrigin()
}

export { SITE_NAME, MODEL_NAME }
