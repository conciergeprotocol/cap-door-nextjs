import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { products as productData } from '@/business/products'

export const metadata: Metadata = {
  title: 'Products',
  description: 'Trail shoes, rain shells, packs, and the rest of the Harbor Goods catalog.',
  alternates: { canonical: '/products' },
  openGraph: { url: '/products' },
}

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Product = {
  id: string
  name: string
  description: string
  category: string
  base_price: string
  min_price: string
  max_price: string
  total_stock: string
}

type SearchParams = Promise<{ category?: string; q?: string }>

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  
  try {
    await ensureSeeded()
  } catch (err) {
    console.error('Seed error:', err)
  }

  let products: Product[] = []
  
  try {
    const conditions: string[] = []
    const queryParams: unknown[] = []
    let paramIndex = 1

    if (params.category) {
      conditions.push(`p.category = $${paramIndex}`)
      queryParams.push(params.category)
      paramIndex++
    }

    if (params.q) {
      conditions.push(`(p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`)
      queryParams.push(`%${params.q}%`)
      paramIndex++
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const result = await query<Product>(`
      SELECT p.id, p.name, p.description, p.category, p.base_price,
             MIN(v.price) as min_price,
             MAX(v.price) as max_price,
             SUM(v.stock) as total_stock
      FROM products p
      LEFT JOIN variants v ON v.product_id = p.id
      ${where}
      GROUP BY p.id
      ORDER BY p.name
    `, queryParams)

    products = result.rows
  } catch (err) {
    console.error('Query error:', err)
  }

  const categories = [
    { id: 'footwear', name: 'Footwear' },
    { id: 'apparel', name: 'Apparel' },
    { id: 'accessories', name: 'Accessories' },
    { id: 'gear', name: 'Gear' },
  ]

  const getProductImage = (productId: string) => {
    const product = productData.find(p => p.id === productId)
    return product?.imageUrl || null
  }

  return (
    <div className="container py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Products</h1>
          <p className="text-muted text-sm mt-1">
            {products.length} items{params.category && ` in ${params.category}`}
          </p>
        </div>
      </div>

      {/* Category filters */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        <Link
          href="/products"
          className={`chip ${!params.category ? 'border-gold' : ''}`}
        >
          All
        </Link>
        {categories.map(cat => (
          <Link
            key={cat.id}
            href={`/products?category=${cat.id}`}
            className={`chip ${params.category === cat.id ? 'border-gold' : ''}`}
          >
            {cat.name}
          </Link>
        ))}
      </div>

      {/* Product grid */}
      {products.length === 0 ? (
        <div className="text-center py-16 text-muted">
          <p>No products found.</p>
          <p className="text-sm mt-2">The database may still be seeding.</p>
        </div>
      ) : (
        <div className="products-grid">
          {products.map(product => {
            const price = Number(product.min_price || product.base_price)
            const maxPrice = Number(product.max_price || product.base_price)
            const stock = Number(product.total_stock || 0)
            const imageUrl = getProductImage(product.id)

            return (
              <Link
                key={product.id}
                href={`/products/${product.id}`}
                className="product-grid-card"
              >
                <div className="product-grid-image">
                  {imageUrl ? (
                    <Image
                      src={imageUrl}
                      alt={product.name}
                      fill
                      sizes="(max-width: 600px) 50vw, (max-width: 900px) 33vw, 25vw"
                      style={{ objectFit: 'cover' }}
                    />
                  ) : (
                    <div className="product-image-placeholder">
                      <span className="text-4xl opacity-50">
                        {product.category === 'footwear' && '👟'}
                        {product.category === 'apparel' && '🧥'}
                        {product.category === 'accessories' && '🧢'}
                        {product.category === 'gear' && '🎒'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="product-grid-info">
                  <h3 className="product-grid-name">{product.name}</h3>
                  <p className="product-grid-category capitalize">{product.category}</p>
                  <div className="product-grid-price">
                    ${price.toFixed(2)}
                    {maxPrice > price && (
                      <span className="text-muted font-normal text-sm"> - ${maxPrice.toFixed(2)}</span>
                    )}
                  </div>
                  {stock > 0 ? (
                    <span className="product-stock-badge" style={{ marginTop: '0.5rem' }}>In Stock</span>
                  ) : (
                    <span className="product-stock-badge out-of-stock" style={{ marginTop: '0.5rem' }}>Out of Stock</span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
