/**
 * Database Seeding for Harbor Goods Demo
 * 
 * Auto-seeds the database on first run with products, customers, and sample orders.
 */

import { query, initSchema, isSeeded, markSeeded, getDatabaseMode } from './db'
import { products } from '@/business/products'
import { pages, demoCustomers, demoOrders } from '@/business/policies'
import crypto from 'crypto'

function hashPassword(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex')
}

export async function ensureSeeded(): Promise<{ seeded: boolean; message: string }> {
  try {
    await initSchema()

    // Always update pages content to ensure policy changes are reflected
    for (const page of pages) {
      await query(`
        INSERT INTO pages (id, title, slug, content, page_type)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (slug) DO UPDATE SET content = EXCLUDED.content, title = EXCLUDED.title
      `, [page.id, page.title, page.slug, page.content, page.pageType])
    }

    if (await isSeeded()) {
      return { seeded: false, message: 'Database already seeded' }
    }

    console.log('[Harbor Goods] Seeding database...')

    for (const product of products) {
      await query(`
        INSERT INTO products (id, name, description, category, base_price, image_url)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO NOTHING
      `, [product.id, product.name, product.description, product.category, product.basePrice, product.imageUrl])

      for (const variant of product.variants) {
        const variantId = `${product.id}-${variant.size.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
        const sku = `HG-${product.id.toUpperCase().slice(0, 6)}-${variant.size.toUpperCase().replace(/[^A-Z0-9]/g, '')}`

        await query(`
          INSERT INTO variants (id, product_id, size, price, stock, sku)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (product_id, size) DO NOTHING
        `, [variantId, product.id, variant.size, variant.price, variant.stock, sku])
      }
    }

    console.log(`[Harbor Goods] Seeded ${products.length} products`)

    for (const page of pages) {
      await query(`
        INSERT INTO pages (id, title, slug, content, page_type)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (slug) DO UPDATE SET content = EXCLUDED.content, title = EXCLUDED.title
      `, [page.id, page.title, page.slug, page.content, page.pageType])
    }

    console.log(`[Harbor Goods] Seeded ${pages.length} pages`)

    for (const customer of demoCustomers) {
      await query(`
        INSERT INTO customers (id, email, name, password_hash)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO NOTHING
      `, [customer.id, customer.email, customer.name, hashPassword(customer.password)])
    }

    console.log(`[Harbor Goods] Seeded ${demoCustomers.length} demo customers`)

    for (const order of demoOrders) {
      const orderId = `ORD-DEMO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
      let total = 0

      const orderItems: Array<{
        variantId: string
        productName: string
        size: string
        quantity: number
        price: number
      }> = []

      for (const item of order.items) {
        const variantResult = await query<{ id: string; price: string; name: string }>(`
          SELECT v.id, v.price, p.name 
          FROM variants v 
          JOIN products p ON p.id = v.product_id
          WHERE v.product_id = $1 AND v.size = $2
        `, [item.productId, item.size])

        if (variantResult.rows.length > 0) {
          const v = variantResult.rows[0]
          const price = Number(v.price)
          total += price * item.quantity
          orderItems.push({
            variantId: v.id,
            productName: v.name,
            size: item.size,
            quantity: item.quantity,
            price,
          })
        }
      }

      if (orderItems.length > 0) {
        const mode = getDatabaseMode()
        const daysAgo = Math.floor(Math.random() * 30)
        
        if (mode === 'postgres') {
          await query(`
            INSERT INTO orders (id, customer_id, status, total, confirmed_at)
            VALUES ($1, $2, $3, $4, NOW() - INTERVAL '${daysAgo} days')
          `, [orderId, order.customerId, order.status, total])
        } else {
          await query(`
            INSERT INTO orders (id, customer_id, status, total, confirmed_at)
            VALUES (?, ?, ?, ?, datetime('now', '-${daysAgo} days'))
          `, [orderId, order.customerId, order.status, total])
        }

        for (const oi of orderItems) {
          await query(`
            INSERT INTO order_items (id, order_id, variant_id, product_name, size, quantity, price)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [crypto.randomUUID(), orderId, oi.variantId, oi.productName, oi.size, oi.quantity, oi.price])
        }
      }
    }

    console.log(`[Harbor Goods] Seeded ${demoOrders.length} demo orders`)

    await markSeeded()
    console.log('[Harbor Goods] Database seeding complete')

    return { seeded: true, message: 'Database seeded successfully' }
  } catch (error) {
    console.error('[Harbor Goods] Seed error:', error)
    throw error
  }
}
