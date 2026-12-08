/**
 * Pages, product copy, and demo passwords refresh on every boot.
 * Demo orders are inserted only the first time.
 */

import { randomBytes, randomUUID } from 'crypto'
import { query, initSchema, isSeeded, markSeeded, withTransaction } from './db'
import { hashPassword } from './passwords'
import { products } from '@/business/products'
import { pages, demoCustomers, demoOrders } from '@/business/policies'
import { site } from '@/business/site'

async function refreshCatalog(): Promise<void> {
  for (const product of products) {
    await query(`
      INSERT INTO products (id, name, description, category, base_price, image_url)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        category = EXCLUDED.category,
        base_price = EXCLUDED.base_price,
        image_url = EXCLUDED.image_url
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

  const keep = products.map((product) => product.id)
  await withTransaction(async (sql) => {
    await sql(`
      DELETE FROM cart_items
      WHERE variant_id IN (SELECT id FROM variants WHERE NOT (product_id = ANY($1)))
    `, [keep])
    await sql(`
      DELETE FROM order_items
      WHERE variant_id IN (SELECT id FROM variants WHERE NOT (product_id = ANY($1)))
    `, [keep])
    await sql(`
      UPDATE orders SET total = COALESCE((
        SELECT SUM(price * quantity) FROM order_items WHERE order_id = orders.id
      ), 0)
    `)
    await sql(`DELETE FROM orders WHERE NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = orders.id)`)
    await sql(`DELETE FROM variants WHERE NOT (product_id = ANY($1))`, [keep])
    await sql(`DELETE FROM products WHERE NOT (id = ANY($1))`, [keep])
  })
}

export async function ensureSeeded(): Promise<{ seeded: boolean; message: string }> {
  await initSchema()

  for (const page of pages) {
    await query(`
      INSERT INTO pages (id, title, slug, content, page_type)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (slug) DO UPDATE SET content = EXCLUDED.content, title = EXCLUDED.title
    `, [page.id, page.title, page.slug, page.content, page.pageType])
  }

  for (const customer of demoCustomers) {
    const existing = await query<{ password_hash: string }>(
      'SELECT password_hash FROM customers WHERE id = $1',
      [customer.id]
    )
    if (existing.rows[0]?.password_hash.startsWith('scrypt$')) continue
    await query(`
      INSERT INTO customers (id, email, name, password_hash)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, name = EXCLUDED.name
    `, [customer.id, customer.email, customer.name, hashPassword(customer.password)])
  }

  await refreshCatalog()

  if (await isSeeded()) {
    return { seeded: false, message: 'Database already seeded' }
  }

  console.log(`[${site.name}] Seeding database...`)

  for (const order of demoOrders) {
    const orderId = `ORD-DEMO-${randomBytes(4).toString('hex').toUpperCase()}`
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
      if (variantResult.rows.length === 0) continue
      const variant = variantResult.rows[0]
      const price = Number(variant.price)
      total += price * item.quantity
      orderItems.push({
        variantId: variant.id,
        productName: variant.name,
        size: item.size,
        quantity: item.quantity,
        price,
      })
    }

    if (orderItems.length === 0) continue
    const daysAgo = Math.floor(Math.random() * 30)
    await query(`
      INSERT INTO orders (id, customer_id, status, total, confirmed_at)
      VALUES ($1, $2, $3, $4, NOW() - ($5 * INTERVAL '1 day'))
    `, [orderId, order.customerId, order.status, total, daysAgo])

    for (const line of orderItems) {
      await query(`
        INSERT INTO order_items (id, order_id, variant_id, product_name, size, quantity, price)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [randomUUID(), orderId, line.variantId, line.productName, line.size, line.quantity, line.price])
    }
  }

  await markSeeded()
  console.log(`[${site.name}] Database seeding complete`)
  return { seeded: true, message: 'Database seeded successfully' }
}
