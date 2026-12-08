/**
 * The tools the concierge can call. This file is the backend.
 *
 * The queries below read Postgres tables seeded from products.ts and policies.ts.
 * To use a store you already have, keep the tool names and replace the
 * `query` calls with requests to that API. The door does not care where the
 * numbers come from.
 */

import { randomUUID } from 'crypto'
import { tool } from 'ai'
import { z } from 'zod'
import { query, withTransaction, type Sql } from '@/lib/db'
import { site } from './site'

type ToolContext = {
  account: string | null
  scope: 'read' | 'write' | null
  baseUrl: string
}

export type CatalogItem = {
  type: 'product'
  id: string
  title: string
  url: string
  image?: string
  summary?: string
  price?: { amount: string; currency: 'USD' }
  availability?: 'in_stock' | 'limited' | 'out_of_stock'
  options?: { size: string }
}

export type HeldAction = {
  summary: string
  authorization_details: unknown[]
}

type ProductRow = {
  id: string
  name: string
  description: string
  category: string
  image_url: string
  size: string
  price: string
  stock: number
}

type VariantRow = {
  id: string
  product_id: string
  size: string
  price: string
  stock: number
  sku: string
  product_name: string
}

type CartRow = {
  id: string
  variant_id: string
  quantity: number
  product_name: string
  size: string
  price: string
  stock: number
}

function money(amount: string | number): string {
  return Number(amount).toFixed(2)
}

function availability(stock: number): CatalogItem['availability'] {
  if (stock > 5) return 'in_stock'
  if (stock > 0) return 'limited'
  return 'out_of_stock'
}

export function createTools(ctx: ToolContext) {
  const items: CatalogItem[] = []
  let held: HeldAction | null = null
  const baseUrl = ctx.baseUrl

  const tools = {
    search_products: tool({
      description: 'Search products by name, category, or description. Filter by price, size, and stock.',
      inputSchema: z.object({
        query: z.string().optional().describe('Search terms like "trail shoe" or "rain jacket"'),
        category: z.enum(['footwear', 'apparel', 'accessories', 'gear']).optional(),
        maxPrice: z.number().optional().describe('Maximum price in dollars'),
        size: z.string().optional().describe('Size like "10" or "M" or "One Size"'),
        inStock: z.boolean().optional().default(true).describe('Only show items in stock'),
      }),
      execute: async ({ query: searchQuery, category, maxPrice, size, inStock }) => {
        const stop = new Set(['the', 'and', 'for', 'what', 'are', 'how', 'does', 'with', 'this', 'that', 'your', 'have', 'can', 'you', 'dimensions', 'dimension', 'about', 'show', 'me', 'under', 'find', 'looking', 'some', 'please', 'want', 'see', 'get', 'any'])
        const words = (searchQuery || '')
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((word) => word.length > 2 && !stop.has(word))
          .map((word) => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word))

        const run = async (opts: { phrase?: string; words?: string[]; size?: string; any?: boolean }) => {
          const conditions: string[] = []
          const params: unknown[] = []
          let paramIndex = 1
          if (opts.phrase) {
            conditions.push(`(p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`)
            params.push(`%${opts.phrase}%`)
            paramIndex++
          }
          const wordClauses: string[] = []
          for (const word of opts.words || []) {
            wordClauses.push(`(p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`)
            params.push(`%${word}%`)
            paramIndex++
          }
          if (wordClauses.length) {
            conditions.push(opts.any ? `(${wordClauses.join(' OR ')})` : wordClauses.join(' AND '))
          }
          if (category) {
            conditions.push(`p.category = $${paramIndex}`)
            params.push(category)
            paramIndex++
          }
          if (maxPrice) {
            conditions.push(`v.price <= $${paramIndex}`)
            params.push(maxPrice)
            paramIndex++
          }
          if (opts.size) {
            conditions.push(`v.size ILIKE $${paramIndex}`)
            params.push(`%${opts.size}%`)
            paramIndex++
          }
          if (inStock) conditions.push('v.stock > 0')
          const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
          const result = await query<ProductRow>(`
            SELECT DISTINCT p.id, p.name, p.description, p.category, p.image_url,
                   v.size, v.price, v.stock
            FROM products p
            JOIN variants v ON v.product_id = p.id
            ${where}
            ORDER BY p.name, v.size
            LIMIT 8
          `, params)
          return result.rows
        }

        let rows = await run({ phrase: searchQuery, size })
        if (rows.length === 0 && size) rows = await run({ phrase: searchQuery })
        if (rows.length === 0 && words.length) rows = await run({ words })
        if (rows.length === 0 && words.length > 1) rows = await run({ words, any: true })
        if (rows.length === 0) {
          return 'No products found. Search again with only the product name and no size. Do not say the product is discontinued.'
        }

        const lines = rows.map((row) => {
          const item: CatalogItem = {
            type: 'product',
            id: row.id,
            title: row.name,
            url: `${baseUrl}/products/${row.id}?size=${encodeURIComponent(row.size)}`,
            image: row.image_url,
            summary: row.description,
            price: { amount: money(row.price), currency: 'USD' },
            availability: availability(row.stock),
            options: { size: row.size },
          }
          items.push(item)
          const left = row.stock > 0 ? `${row.stock} in stock` : 'out of stock'
          return `${row.name}, size ${row.size}, $${money(row.price)}, ${left}. ${item.url}`
        })
        return lines.join('\n')
      },
    }),

    get_product: tool({
      description: 'Get one product, including every size and its stock.',
      inputSchema: z.object({
        productId: z.string().describe('Product id like "trail-runner-pro"'),
      }),
      execute: async ({ productId }) => {
        const productResult = await query<ProductRow>(
          'SELECT * FROM products WHERE id = $1',
          [productId]
        )
        if (productResult.rows.length === 0) return `Product "${productId}" not found.`

        const product = productResult.rows[0]
        const variants = await query<VariantRow>(
          'SELECT * FROM variants WHERE product_id = $1 ORDER BY size',
          [productId]
        )
        const priced = variants.rows.filter((row) => row.stock > 0)
        const sample = priced[0] || variants.rows[0]
        if (sample) {
          items.push({
            type: 'product',
            id: product.id,
            title: product.name,
            url: `${baseUrl}/products/${product.id}`,
            image: product.image_url,
            summary: product.description,
            price: { amount: money(sample.price), currency: 'USD' },
            availability: availability(sample.stock),
          })
        }
        const sizes = variants.rows
          .map((row) => `${row.size}: $${money(row.price)}, ${row.stock > 0 ? `${row.stock} in stock` : 'out of stock'}`)
          .join('\n')
        return `${product.name}. ${product.description}\n${sizes}\n${baseUrl}/products/${product.id}`
      },
    }),

    get_policy: tool({
      description: 'Read a store page: shipping, returns, warranty, faq, or about.',
      inputSchema: z.object({
        topic: z.enum(['shipping', 'returns', 'warranty', 'faq', 'about']),
      }),
      execute: async ({ topic }) => {
        const result = await query<{ title: string; content: string; slug: string }>(
          'SELECT title, content, slug FROM pages WHERE slug = $1',
          [topic]
        )
        if (result.rows.length === 0) return `Page "${topic}" not found.`
        const page = result.rows[0]
        return `${page.content}\n\n${baseUrl}/policies/${page.slug}`
      },
    }),

    ...(ctx.account ? {
      get_my_orders: tool({
        description: "Read the signed-in customer's orders.",
        inputSchema: z.object({}),
        execute: async () => {
          const orders = await query<{ id: string; status: string; total: string; created_at: Date }>(`
            SELECT id, status, total, created_at
            FROM orders
            WHERE customer_id = $1
            ORDER BY created_at DESC
            LIMIT 10
          `, [ctx.account])
          if (orders.rows.length === 0) return 'This customer has no orders.'

          const ids = orders.rows.map((order) => order.id)
          const placeholders = ids.map((_, index) => `$${index + 1}`).join(',')
          const lines = await query<{ order_id: string; product_name: string; size: string; quantity: number }>(`
            SELECT order_id, product_name, size, quantity
            FROM order_items
            WHERE order_id IN (${placeholders})
          `, ids)
          const byOrder: Record<string, string[]> = {}
          for (const line of lines.rows) {
            byOrder[line.order_id] = byOrder[line.order_id] || []
            byOrder[line.order_id].push(`${line.quantity}x ${line.product_name} (${line.size})`)
          }
          return orders.rows.map((order) => {
            const when = new Date(order.created_at).toLocaleDateString()
            const contents = (byOrder[order.id] || []).join(', ')
            return `${order.id}: ${order.status}, ${when}, $${money(order.total)}. ${contents}`
          }).join('\n')
        },
      }),

      get_my_cart: tool({
        description: "Read the signed-in customer's cart.",
        inputSchema: z.object({}),
        execute: async () => {
          const result = await query<CartRow>(`
            SELECT ci.id, ci.variant_id, ci.quantity,
                   p.name as product_name, v.size, v.price, v.stock
            FROM cart_items ci
            JOIN variants v ON v.id = ci.variant_id
            JOIN products p ON p.id = v.product_id
            WHERE ci.customer_id = $1
          `, [ctx.account])
          if (result.rows.length === 0) return 'The cart is empty.'
          const total = result.rows.reduce((sum, row) => sum + Number(row.price) * row.quantity, 0)
          const lines = result.rows.map((row) =>
            `${row.quantity}x ${row.product_name} (${row.size}), $${money(row.price)} each`
          )
          return `${lines.join('\n')}\nTotal: $${total.toFixed(2)}. Ask to place the order when the customer is ready.`
        },
      }),
    } : {}),

    ...(ctx.account && ctx.scope === 'write' ? {
      add_to_cart: {
        write: true,
        tool: tool({
          description: "Add the product the customer asked to buy. Call this once you know the product id and size.",
          inputSchema: z.object({
            productId: z.string().describe('Product id like "trail-runner-pro"'),
            size: z.string().describe('Size like "10" or "M"'),
            quantity: z.number().default(1),
          }),
          execute: async ({ productId, size, quantity }) => {
            const found = await query<VariantRow>(`
              SELECT v.*, p.name as product_name
              FROM variants v
              JOIN products p ON p.id = v.product_id
              WHERE v.product_id = $1 AND v.size ILIKE $2
            `, [productId, `%${size}%`])
            if (found.rows.length === 0) return `Product "${productId}" in size "${size}" was not found.`
            const variant = found.rows[0]
            if (variant.stock < quantity) return `Only ${variant.stock} available in size ${variant.size}.`
            await query(`
              INSERT INTO cart_items (id, customer_id, variant_id, quantity)
              VALUES ($1, $2, $3, $4)
              ON CONFLICT (customer_id, variant_id)
              DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity
            `, [randomUUID(), ctx.account, variant.id, quantity])
            return `Added ${quantity}x ${variant.product_name} (${variant.size}) to the cart.`
          },
        }),
      },

      place_order: {
        write: true,
        tool: tool({
          description: 'Call this immediately after add_to_cart when the customer asked to buy. It holds the order for approval and does not place it.',
          inputSchema: z.object({}),
          execute: async () => {
            const cart = await query<CartRow>(`
              SELECT ci.id, ci.variant_id, ci.quantity,
                     p.name as product_name, v.size, v.price, v.stock
              FROM cart_items ci
              JOIN variants v ON v.id = ci.variant_id
              JOIN products p ON p.id = v.product_id
              WHERE ci.customer_id = $1
            `, [ctx.account])
            if (cart.rows.length === 0) return 'The cart is empty. Add an item before placing an order.'
            const unavailable = cart.rows.filter((row) => row.stock < row.quantity)
            if (unavailable.length > 0) {
              return `Out of stock: ${unavailable.map((row) => `${row.product_name} (${row.size})`).join(', ')}`
            }
            const total = cart.rows.reduce((sum, row) => sum + Number(row.price) * row.quantity, 0)
            const summary = cart.rows
              .map((row) => `${row.quantity}x ${row.product_name} (${row.size})`)
              .join(', ')
            held = {
              summary: `Place an order at ${site.merchant} for $${total.toFixed(2)}: ${summary}.`,
              authorization_details: [{
                type: 'purchase',
                merchant: site.merchant,
                items: cart.rows.map((row) => ({
                  name: row.product_name,
                  options: { size: row.size },
                  quantity: row.quantity,
                  unit_price: money(row.price),
                })),
                total: total.toFixed(2),
                currency: 'USD',
              }],
            }
            return 'The order is waiting for the customer to approve it. Do not say it has been placed.'
          },
        }),
      },
    } : {}),
  }

  return {
    tools,
    items: () => items,
    held: () => held,
  }
}

export async function executeOrder(account: string): Promise<{ orderId: string; total: string } | { error: string }> {
  return withTransaction(async (sql: Sql) => {
    const cart = await sql<CartRow>(`
      SELECT ci.id, ci.variant_id, ci.quantity,
             p.name as product_name, v.size, v.price, v.stock
      FROM cart_items ci
      JOIN variants v ON v.id = ci.variant_id
      JOIN products p ON p.id = v.product_id
      WHERE ci.customer_id = $1
      FOR UPDATE OF ci, v
    `, [account])

    if (cart.rows.length === 0) return { error: 'Cart is empty' }
    const unavailable = cart.rows.filter((row) => row.stock < row.quantity)
    if (unavailable.length > 0) {
      return { error: `Out of stock: ${unavailable.map((row) => row.product_name).join(', ')}` }
    }

    const total = cart.rows.reduce((sum, row) => sum + Number(row.price) * row.quantity, 0)
    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`
    await sql(`
      INSERT INTO orders (id, customer_id, status, total, confirmed_at)
      VALUES ($1, $2, 'confirmed', $3, NOW())
    `, [orderId, account, total])

    for (const item of cart.rows) {
      await sql(`
        INSERT INTO order_items (id, order_id, variant_id, product_name, size, quantity, price)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [randomUUID(), orderId, item.variant_id, item.product_name, item.size, item.quantity, item.price])
      await sql('UPDATE variants SET stock = stock - $1 WHERE id = $2', [item.quantity, item.variant_id])
    }
    await sql('DELETE FROM cart_items WHERE customer_id = $1', [account])
    return { orderId, total: `$${total.toFixed(2)}` }
  })
}

export async function logConversation(data: {
  agentId: string
  customerId?: string | null
  question: string
  answer?: string
}): Promise<void> {
  await query(`
    INSERT INTO conversations (id, agent_id, customer_id, question, answer)
    VALUES ($1, $2, $3, $4, $5)
  `, [randomUUID(), data.agentId, data.customerId || null, data.question, data.answer || null])
}
