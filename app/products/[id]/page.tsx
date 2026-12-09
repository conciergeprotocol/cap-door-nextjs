import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { Metadata } from 'next'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { products as productData } from '@/business/products'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params
  try {
    await ensureSeeded()
    const result = await query<{ name: string; description: string; category: string }>(`
      SELECT name, description, category FROM products WHERE id = $1
    `, [id])
    if (result.rows.length === 0) {
      return { title: 'Product Not Found' }
    }
    const product = result.rows[0]
    return {
      title: product.name,
      description: product.description,
      alternates: { canonical: `/products/${id}` },
      openGraph: {
        title: `${product.name} · Harbor Goods`,
        description: product.description,
        url: `/products/${id}`,
        type: 'website',
      },
    }
  } catch {
    return { title: 'Product' }
  }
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
  size: string
  price: string
  stock: number
  sku: string
}

function getExampleQuestions(product: Product, variants: Variant[]): string[] {
  const { name, category } = product
  const sizes = variants.map(v => v.size)
  
  switch (category) {
    case 'footwear':
      return [
        `What sizes are available for the ${name}?`,
        `Is the ${name} waterproof?`,
        `How does the ${name} fit?`,
      ]
    case 'apparel':
      return [
        `What sizes do you have in the ${name}?`,
        `Is the ${name} machine washable?`,
        `What's the warmth rating of the ${name}?`,
      ]
    case 'accessories':
      return [
        `Is the ${name} in stock?`,
        `What colors does the ${name} come in?`,
        `Can I use the ${name} in the rain?`,
      ]
    case 'gear':
      return [
        `What are the dimensions of the ${name}?`,
        `Is the ${name} waterproof?`,
        `What's included with the ${name}?`,
      ]
    default:
      return [
        `Tell me about the ${name}`,
        `Is the ${name} in stock?`,
      ]
  }
}

export default async function ProductPage({
  params,
}: {
  params: Params
}) {
  const { id } = await params
  
  try {
    await ensureSeeded()
  } catch (err) {
    console.error('Seed error:', err)
  }

  let product: Product | null = null
  let variants: Variant[] = []

  try {
    const productResult = await query<Product>(`
      SELECT * FROM products WHERE id = $1
    `, [id])

    if (productResult.rows.length === 0) {
      notFound()
    }

    product = productResult.rows[0]

    const variantsResult = await query<Variant>(`
      SELECT * FROM variants WHERE product_id = $1 ORDER BY size
    `, [id])

    variants = variantsResult.rows
  } catch (err) {
    console.error('Query error:', err)
    notFound()
  }

  if (!product) {
    notFound()
  }

  const productInfo = productData.find(p => p.id === id)
  const minPrice = Math.min(...variants.map(v => Number(v.price)))
  const maxPrice = Math.max(...variants.map(v => Number(v.price)))
  const totalStock = variants.reduce((sum, v) => sum + v.stock, 0)
  const exampleQuestions = getExampleQuestions(product, variants)

  const baseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL 
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL 
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000'

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: productInfo?.imageUrl || `${baseUrl}/icon`,
    brand: {
      '@type': 'Brand',
      name: 'Harbor Goods',
    },
    offers: variants.map(v => ({
      '@type': 'Offer',
      price: Number(v.price).toFixed(2),
      priceCurrency: 'USD',
      availability: v.stock > 0 
        ? 'https://schema.org/InStock' 
        : 'https://schema.org/OutOfStock',
      sku: v.sku,
      itemCondition: 'https://schema.org/NewCondition',
    })),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="container">
      {/* Breadcrumb */}
      <nav className="text-sm text-muted py-4">
        <Link href="/products" className="hover:text-foreground">Products</Link>
        <span className="mx-2">/</span>
        <Link href={`/products?category=${product.category}`} className="hover:text-foreground capitalize">
          {product.category}
        </Link>
        <span className="mx-2">/</span>
        <span>{product.name}</span>
      </nav>

      <div className="product-detail-layout">
        {/* Product Image */}
        <div className="product-detail-image">
          {productInfo?.imageUrl ? (
            <>
              <Image
                src={productInfo.imageUrl}
                alt={product.name}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 50vw"
                style={{ objectFit: 'cover' }}
              />
              {productInfo.imageCredit && (
                <div className="product-image-credit">
                  Photo by{' '}
                  <a 
                    href={`https://unsplash.com/@${productInfo.imageCredit.username}?utm_source=harbor_goods&utm_medium=referral`}
                    target="_blank"
                    rel="noopener"
                  >
                    {productInfo.imageCredit.name}
                  </a>{' '}
                  on{' '}
                  <a 
                    href="https://unsplash.com/?utm_source=harbor_goods&utm_medium=referral"
                    target="_blank"
                    rel="noopener"
                  >
                    Unsplash
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="product-image-placeholder">
              <span className="text-8xl opacity-50">
                {product.category === 'footwear' && '👟'}
                {product.category === 'apparel' && '🧥'}
                {product.category === 'accessories' && '🧢'}
                {product.category === 'gear' && '🎒'}
              </span>
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="product-info">
          <div className="product-header">
            <p className="text-muted capitalize text-sm">{product.category}</p>
            <h1 className="product-title">{product.name}</h1>
            <div className="product-price">
              ${minPrice.toFixed(2)}
              {maxPrice > minPrice && (
                <span className="text-muted font-normal text-lg"> - ${maxPrice.toFixed(2)}</span>
              )}
            </div>
            {totalStock > 0 ? (
              <span className="product-stock-badge">In Stock</span>
            ) : (
              <span className="product-stock-badge out-of-stock">Out of Stock</span>
            )}
          </div>

          <p className="product-description">{product.description}</p>

          {/* Size selector */}
          <div className="product-variants">
            <label className="variant-label">Select Size</label>
            <div className="variant-options">
              {variants.map(variant => (
                <button
                  key={variant.id}
                  className={`variant-btn ${variant.stock === 0 ? '' : ''}`}
                  disabled={variant.stock === 0}
                >
                  <div className="font-medium">{variant.size}</div>
                  <div className="text-xs text-muted">
                    ${Number(variant.price).toFixed(2)}
                  </div>
                  <div className={`text-xs mt-1 ${
                    variant.stock > 5 ? 'text-green-600' : 
                    variant.stock > 0 ? 'text-gold' : 
                    'text-red-600'
                  }`}>
                    {variant.stock > 5 ? 'In Stock' : variant.stock > 0 ? `${variant.stock} left` : 'Out'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Add to cart (demo only) */}
          <div>
            <button className="btn btn-primary w-full" disabled>
              Add to Cart (Demo)
            </button>
            <p className="text-xs text-muted text-center mt-2">
              Sign in through the CAP door to add items to your cart
            </p>
          </div>

          {/* Features */}
          <div className="product-features">
            <div className="feature-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
              <span>Free Shipping</span>
            </div>
            <div className="feature-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12l2 2 4-4m6 0l2-2 4 4M12 8v4"/>
              </svg>
              <span>60-Day Returns</span>
            </div>
            <div className="feature-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <span>Lifetime Warranty</span>
            </div>
          </div>

          {/* CAP info */}
          <div className="product-ask-card">
            <h3>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M9 9a3 3 0 115.4 1.8L12 13m0 4h.01"/>
              </svg>
              Ask the Concierge
            </h3>
            <p>AI agents can ask about this product through our CAP door:</p>
            <div className="product-example-questions">
              {exampleQuestions.map((q, i) => (
                <Link key={i} href={`/try?q=${encodeURIComponent(q)}`}>
                  <button className="example-question-btn">
                    "{q}"
                  </button>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  )
}
