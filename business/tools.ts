/**
 * Harbor Goods CAP Tools
 * 
 * These tools power the CAP door's Ask, Sign in, and Act capabilities.
 * Edit this file to customize how agents interact with your business.
 */

import { tool } from 'ai'
import { z } from 'zod'
import { query } from '@/lib/db'

type ToolContext = {
  account: string | null
  scope: 'read' | 'write' | null
  baseUrl: string
}

type Product = {
  id: string
  name: string
  description: string
  category: string
  base_price: string
}

type Variant = {
  id: string
  product_id: string
  size: string
  price: string
  stock: number
  sku: string
}

type Page = {
  id: string
  title: string
  slug: string
  content: string
  page_type: string
}

type CartItem = {
  id: string
  variant_id: string
  quantity: number
  product_name: string
  size: string
  price: string
  stock: number
}

type Order = {
  id: string
  status: string
  total: string
  created_at: Date
  items: Array<{ product_name: string; size: string; quantity: number; price: string }>
}

type OrderItem = {
  product_name: string
  size: string
  quantity: number
  price: string
}

export function createTools(ctx: ToolContext) {
  const baseUrl = ctx.baseUrl

  return {
    search_products: tool({
      description: 'Search products by name, category, or description. Filter by price range, size, and stock.',
      inputSchema: z.object({
        query: z.string().optional().describe('Search terms like "trail shoe" or "rain jacket"'),
        category: z.enum(['footwear', 'apparel', 'accessories', 'gear']).optional(),
        maxPrice: z.number().optional().describe('Maximum price in dollars'),
        size: z.string().optional().describe('Size like "10" or "M" or "One Size"'),
        inStock: z.boolean().optional().default(true).describe('Only show items in stock'),
      }),
      execute: async ({ query: searchQuery, category, maxPrice, size, inStock }) => {
        const conditions: string[] = []
        const params: unknown[] = []
        let paramIndex = 1

        if (searchQuery) {
          conditions.push(`(p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`)
          params.push(`%${searchQuery}%`)
          paramIndex++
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

        if (size) {
          conditions.push(`v.size ILIKE $${paramIndex}`)
          params.push(`%${size}%`)
          paramIndex++
        }

        if (inStock) {
          conditions.push('v.stock > 0')
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

        const result = await query<Product & Variant & { image_url: string }>(`
          SELECT DISTINCT p.id, p.name, p.description, p.category, p.image_url,
                 v.size, v.price, v.stock, v.id as variant_id
          FROM products p
          JOIN variants v ON v.product_id = p.id
          ${where}
          ORDER BY p.name, v.size
          LIMIT 10
        `, params)

        if (result.rows.length === 0) {
          return 'No products found matching your criteria. Try broadening your search.'
        }

        const products = result.rows.map(r => ({
          type: 'product' as const,
          title: r.name,
          url: `${baseUrl}/products/${r.id}?size=${encodeURIComponent(r.size)}`,
          image: r.image_url,
          price: `$${Number(r.price).toFixed(2)}`,
          size: r.size,
          stock: r.stock > 5 ? 'In Stock' : r.stock > 0 ? `${r.stock} left` : 'Out of Stock',
        }))

        return JSON.stringify({ items: products }, null, 2)
      },
    }),

    get_product: tool({
      description: 'Get detailed information about a specific product including all sizes and stock.',
      inputSchema: z.object({
        productId: z.string().describe('Product ID like "trail-runner-pro"'),
      }),
      execute: async ({ productId }) => {
        const productResult = await query<Product & { image_url: string }>(`
          SELECT * FROM products WHERE id = $1
        `, [productId])

        if (productResult.rows.length === 0) {
          return `Product "${productId}" not found.`
        }

        const product = productResult.rows[0]
        const variantsResult = await query<Variant>(`
          SELECT * FROM variants WHERE product_id = $1 ORDER BY size
        `, [productId])

        const variants = variantsResult.rows.map(v => ({
          size: v.size,
          price: `$${Number(v.price).toFixed(2)}`,
          stock: v.stock > 0 ? `${v.stock} in stock` : 'out of stock',
        }))

        const item = {
          type: 'product' as const,
          title: product.name,
          url: `${baseUrl}/products/${product.id}`,
          image: product.image_url,
          description: product.description,
          category: product.category,
          variants,
        }

        return JSON.stringify({ items: [item] }, null, 2)
      },
    }),

    get_policy: tool({
      description: 'Get store policies: shipping, returns, warranty, FAQ, or about.',
      inputSchema: z.object({
        topic: z.enum(['shipping', 'returns', 'warranty', 'faq', 'about']).describe('Policy topic'),
      }),
      execute: async ({ topic }) => {
        const result = await query<Page>(`
          SELECT title, content, slug FROM pages WHERE slug = $1
        `, [topic])

        if (result.rows.length === 0) {
          return `Policy "${topic}" not found.`
        }

        const page = result.rows[0]
        return `${page.content}\n\nRead more: ${baseUrl}/policies/${page.slug}`
      },
    }),

    get_my_orders: ctx.account ? tool({
      description: 'Get the signed-in customer\'s order history.',
      inputSchema: z.object({}),
      execute: async () => {
        const ordersResult = await query<Order>(`
          SELECT id, status, total, created_at
          FROM orders
          WHERE customer_id = $1
          ORDER BY created_at DESC
          LIMIT 10
        `, [ctx.account])

        if (ordersResult.rows.length === 0) {
          return JSON.stringify({ orders: [], message: 'No orders found.' })
        }

        const orderIds = ordersResult.rows.map(o => o.id)
        const placeholders = orderIds.map((_, i) => `$${i + 1}`).join(',')
        
        const itemsResult = await query<OrderItem & { order_id: string }>(`
          SELECT order_id, product_name, size, quantity, price
          FROM order_items
          WHERE order_id IN (${placeholders})
        `, orderIds)

        const itemsByOrder: Record<string, Array<{ name: string; size: string; quantity: number; price: string }>> = {}
        for (const item of itemsResult.rows) {
          if (!itemsByOrder[item.order_id]) {
            itemsByOrder[item.order_id] = []
          }
          itemsByOrder[item.order_id].push({
            name: item.product_name,
            size: item.size,
            quantity: item.quantity,
            price: `$${Number(item.price).toFixed(2)}`,
          })
        }

        const orders = ordersResult.rows.map(o => ({
          id: o.id,
          status: o.status,
          total: `$${Number(o.total).toFixed(2)}`,
          date: new Date(o.created_at).toLocaleDateString(),
          items: itemsByOrder[o.id] || [],
        }))

        return JSON.stringify({ orders })
      },
    }) : undefined,

    get_my_cart: ctx.account ? tool({
      description: 'Get the signed-in customer\'s shopping cart.',
      inputSchema: z.object({}),
      execute: async () => {
        const result = await query<CartItem>(`
          SELECT ci.id, ci.variant_id, ci.quantity, 
                 p.name as product_name, v.size, v.price, v.stock
          FROM cart_items ci
          JOIN variants v ON v.id = ci.variant_id
          JOIN products p ON p.id = v.product_id
          WHERE ci.customer_id = $1
        `, [ctx.account])

        if (result.rows.length === 0) {
          return 'Your cart is empty.'
        }

        const items = result.rows.map(i => ({
          product: i.product_name,
          size: i.size,
          quantity: i.quantity,
          price: `$${Number(i.price).toFixed(2)}`,
          available: i.stock >= i.quantity,
        }))

        const total = result.rows.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0)

        return JSON.stringify({
          items,
          total: `$${total.toFixed(2)}`,
          checkoutUrl: `${baseUrl}/checkout`,
        }, null, 2)
      },
    }) : undefined,

    add_to_cart: ctx.account && ctx.scope === 'write' ? {
      write: true,
      tool: tool({
        description: 'Add a product to the signed-in customer\'s cart.',
        inputSchema: z.object({
          productId: z.string().describe('Product ID like "trail-runner-pro"'),
          size: z.string().describe('Size like "10" or "M"'),
          quantity: z.number().default(1).describe('Quantity to add'),
        }),
        execute: async ({ productId, size, quantity }) => {
          const variantResult = await query<Variant & { product_name: string }>(`
            SELECT v.*, p.name as product_name 
            FROM variants v
            JOIN products p ON p.id = v.product_id
            WHERE v.product_id = $1 AND v.size ILIKE $2
          `, [productId, `%${size}%`])

          if (variantResult.rows.length === 0) {
            return `Product "${productId}" in size "${size}" not found.`
          }

          const variant = variantResult.rows[0]

          if (variant.stock < quantity) {
            return `Only ${variant.stock} available in size ${variant.size}.`
          }

          await query(`
            INSERT INTO cart_items (id, customer_id, variant_id, quantity)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (customer_id, variant_id) 
            DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity
          `, [crypto.randomUUID(), ctx.account, variant.id, quantity])

          return `Added ${quantity}x ${variant.product_name} (${variant.size}) to your cart.`
        },
      }),
    } : undefined,

    place_order: ctx.account && ctx.scope === 'write' ? {
      write: true,
      tool: tool({
        description: 'Place an order for all items in the cart. This requires confirmation.',
        inputSchema: z.object({}),
        execute: async () => {
          const cartResult = await query<CartItem>(`
            SELECT ci.id, ci.variant_id, ci.quantity,
                   p.name as product_name, v.size, v.price, v.stock
            FROM cart_items ci
            JOIN variants v ON v.id = ci.variant_id
            JOIN products p ON p.id = v.product_id
            WHERE ci.customer_id = $1
          `, [ctx.account])

          if (cartResult.rows.length === 0) {
            return 'Your cart is empty. Add items before placing an order.'
          }

          const items = cartResult.rows
          const unavailable = items.filter(i => i.stock < i.quantity)

          if (unavailable.length > 0) {
            return `Some items are out of stock: ${unavailable.map(i => `${i.product_name} (${i.size})`).join(', ')}`
          }

          const total = items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0)
          const itemsSummary = items.map(i => `${i.quantity}x ${i.product_name} (${i.size}) - $${(Number(i.price) * i.quantity).toFixed(2)}`).join('\n')

          return JSON.stringify({
            confirm: {
              summary: `Place order for $${total.toFixed(2)}:\n${itemsSummary}`,
              authorization_details: [{
                type: 'purchase',
                merchant: 'Harbor Goods',
                items: items.map(i => ({
                  name: i.product_name,
                  options: { size: i.size },
                  quantity: i.quantity,
                  unit_price: i.price,
                })),
                total: total.toFixed(2),
                currency: 'USD',
              }],
            },
          })
        },
      }),
    } : undefined,
  }
}

export async function executeOrder(account: string): Promise<{ orderId: string; total: string } | { error: string }> {
  const cartResult = await query<CartItem>(`
    SELECT ci.id, ci.variant_id, ci.quantity,
           p.name as product_name, v.size, v.price, v.stock
    FROM cart_items ci
    JOIN variants v ON v.id = ci.variant_id
    JOIN products p ON p.id = v.product_id
    WHERE ci.customer_id = $1
    FOR UPDATE
  `, [account])

  if (cartResult.rows.length === 0) {
    return { error: 'Cart is empty' }
  }

  const items = cartResult.rows
  const unavailable = items.filter(i => i.stock < i.quantity)

  if (unavailable.length > 0) {
    return { error: `Items out of stock: ${unavailable.map(i => i.product_name).join(', ')}` }
  }

  const total = items.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0)
  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`

  await query(`
    INSERT INTO orders (id, customer_id, status, total, confirmed_at)
    VALUES ($1, $2, 'confirmed', $3, NOW())
  `, [orderId, account, total])

  for (const item of items) {
    await query(`
      INSERT INTO order_items (id, order_id, variant_id, product_name, size, quantity, price)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [crypto.randomUUID(), orderId, item.variant_id, item.product_name, item.size, item.quantity, item.price])

    await query(`UPDATE variants SET stock = stock - $1 WHERE id = $2`, [item.quantity, item.variant_id])
  }

  await query(`DELETE FROM cart_items WHERE customer_id = $1`, [account])

  return { orderId, total: `$${total.toFixed(2)}` }
}

export async function logConversation(data: {
  agentId: string
  customerId?: string | null
  question: string
  answer?: string
  actions?: string
  pendingConfirm?: string
}): Promise<void> {
  await query(`
    INSERT INTO conversations (id, agent_id, customer_id, question, answer, actions, pending_confirm)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
  `, [
    crypto.randomUUID(),
    data.agentId,
    data.customerId || null,
    data.question,
    data.answer || null,
    data.actions || null,
    data.pendingConfirm || null,
  ])
}
