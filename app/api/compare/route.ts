import { NextResponse } from 'next/server'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText, tool } from 'ai'
import { getVercelOidcToken } from '@vercel/oidc'
import { z } from 'zod'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'

export const runtime = 'nodejs'
export const maxDuration = 60

const MODEL_NAME = process.env.CAP_MODEL || 'nvidia/nemotron-3.5-lightning-free'

type ModelType = Parameters<typeof generateText>[0]['model']

async function getModel(): Promise<ModelType | null> {
  if (process.env.AI_GATEWAY_API_KEY) {
    const gateway = createOpenAI({
      apiKey: process.env.AI_GATEWAY_API_KEY,
      baseURL: 'https://ai-gateway.vercel.sh/v1',
    })
    return gateway(MODEL_NAME) as unknown as ModelType
  }
  
  let token: string | undefined
  if (process.env.VERCEL) {
    try {
      token = await getVercelOidcToken()
    } catch {
      // Fall through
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
    return gateway(MODEL_NAME) as unknown as ModelType
  }
  
  return null
}

type Product = {
  id: string
  name: string
  description: string
  category: string
}

type Variant = {
  size: string
  price: string
  stock: number
}

type Page = {
  title: string
  content: string
  slug: string
}

export async function POST(request: Request) {
  try {
    await ensureSeeded()
    
    const { message } = await request.json()
    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'message is required' }, { status: 400 })
    }

    const baseUrl = new URL(request.url).origin
    const model = await getModel()

    if (!model) {
      return NextResponse.json({ 
        error: 'AI Gateway authentication required. Set AI_GATEWAY_API_KEY or deploy to Vercel.' 
      }, { status: 503 })
    }

    const capResult = await runCapPath(message, baseUrl, model)
    const fetchResult = await runFetchPath(message, baseUrl, model)

    return NextResponse.json({
      cap: capResult,
      fetch: fetchResult,
      message,
    })
  } catch (error) {
    console.error('Compare error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Comparison failed' },
      { status: 500 }
    )
  }
}

async function runCapPath(message: string, baseUrl: string, model: ModelType) {
  const startTime = Date.now()
  const toolCalls: string[] = []
  
  const searchProducts = tool({
    description: 'Search products by name, category, price, size, stock',
    parameters: z.object({
      query: z.string().optional(),
      maxPrice: z.number().optional(),
      size: z.string().optional(),
      inStock: z.boolean().optional().default(true),
    }),
    execute: async ({ query: q, maxPrice, size, inStock }) => {
      toolCalls.push(`search_products(${JSON.stringify({ query: q, maxPrice, size, inStock })})`)
      
      const conditions: string[] = []
      const params: unknown[] = []
      let idx = 1
      
      if (q) {
        conditions.push(`(p.name ILIKE $${idx} OR p.description ILIKE $${idx})`)
        params.push(`%${q}%`)
        idx++
      }
      if (maxPrice) {
        conditions.push(`v.price <= $${idx}`)
        params.push(maxPrice)
        idx++
      }
      if (size) {
        conditions.push(`v.size ILIKE $${idx}`)
        params.push(`%${size}%`)
        idx++
      }
      if (inStock) {
        conditions.push('v.stock > 0')
      }
      
      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      const result = await query<Product & Variant>(`
        SELECT p.id, p.name, p.description, v.size, v.price, v.stock
        FROM products p JOIN variants v ON v.product_id = p.id
        ${where} ORDER BY p.name LIMIT 5
      `, params)
      
      return result.rows.map(r => ({
        name: r.name,
        size: r.size,
        price: `$${Number(r.price).toFixed(2)}`,
        stock: r.stock > 0 ? 'in stock' : 'out of stock',
        url: `${baseUrl}/products/${r.id}`,
      }))
    },
  })
  
  const getPolicy = tool({
    description: 'Get store policies',
    parameters: z.object({
      topic: z.enum(['shipping', 'returns', 'warranty', 'faq']),
    }),
    execute: async ({ topic }) => {
      toolCalls.push(`get_policy(${topic})`)
      const result = await query<Page>(`SELECT title, content, slug FROM pages WHERE slug = $1`, [topic])
      if (result.rows.length === 0) return 'Policy not found'
      return `${result.rows[0].content.slice(0, 500)}...\n\nMore: ${baseUrl}/policies/${result.rows[0].slug}`
    },
  })

  try {
    const result = await generateText({
      model,
      system: `You are the concierge for Harbor Goods, an outdoor gear store at ${baseUrl}. Answer from the product catalog and policies. Include links.`,
      messages: [{ role: 'user', content: message }],
      tools: { search_products: searchProducts, get_policy: getPolicy },
      maxSteps: 4,
    })

    const endTime = Date.now()
    return {
      reply: result.text || 'No response',
      toolCalls,
      steps: toolCalls.length,
      tokens: {
        input: result.usage?.promptTokens || 0,
        output: result.usage?.completionTokens || 0,
        total: (result.usage?.promptTokens || 0) + (result.usage?.completionTokens || 0),
      },
      timeMs: endTime - startTime,
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error'
    return {
      reply: '',
      toolCalls,
      steps: toolCalls.length,
      tokens: { input: 0, output: 0, total: 0 },
      timeMs: Date.now() - startTime,
      error: errorMsg,
    }
  }
}

async function runFetchPath(message: string, baseUrl: string, model: ModelType) {
  const startTime = Date.now()
  const toolCalls: string[] = []
  
  const fetchPage = tool({
    description: 'Fetch and read a page from the website',
    parameters: z.object({
      url: z.string(),
    }),
    execute: async ({ url }) => {
      toolCalls.push(`fetch_page(${url})`)
      try {
        const resolvedUrl = url.startsWith('/') ? `${baseUrl}${url}` : url
        const res = await fetch(resolvedUrl, { 
          signal: AbortSignal.timeout(5000),
          headers: { 'Accept': 'text/html' },
        })
        if (!res.ok) return `Error: ${res.status}`
        const html = await res.text()
        const text = html
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 3000)
        return text
      } catch (err) {
        return `Fetch error: ${err instanceof Error ? err.message : 'Unknown'}`
      }
    },
  })
  
  const listPages = tool({
    description: 'List available pages on the site',
    parameters: z.object({}),
    execute: async () => {
      toolCalls.push('list_pages()')
      return `Available pages:
- ${baseUrl}/ (home)
- ${baseUrl}/products (catalog)
- ${baseUrl}/products/trail-runner-pro
- ${baseUrl}/products/cloud-stride
- ${baseUrl}/policies/shipping
- ${baseUrl}/policies/returns
- ${baseUrl}/policies/faq`
    },
  })

  try {
    const result = await generateText({
      model,
      system: `You are helping a user find information on a website at ${baseUrl}. Use the tools to fetch and read pages to answer questions.`,
      messages: [{ role: 'user', content: message }],
      tools: { fetch_page: fetchPage, list_pages: listPages },
      maxSteps: 6,
    })

    const endTime = Date.now()
    return {
      reply: result.text || 'No response',
      toolCalls,
      steps: toolCalls.length,
      tokens: {
        input: result.usage?.promptTokens || 0,
        output: result.usage?.completionTokens || 0,
        total: (result.usage?.promptTokens || 0) + (result.usage?.completionTokens || 0),
      },
      timeMs: endTime - startTime,
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error'
    return {
      reply: '',
      toolCalls,
      steps: toolCalls.length,
      tokens: { input: 0, output: 0, total: 0 },
      timeMs: Date.now() - startTime,
      error: errorMsg,
    }
  }
}
