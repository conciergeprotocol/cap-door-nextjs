import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { products as productData } from '@/business/products'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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

type Params = Promise<{ id: string }>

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

  return (
    <div className="py-8">
      <div className="container">
        {/* Breadcrumb */}
        <nav className="text-sm text-muted mb-8">
          <Link href="/products" className="hover:text-foreground">Products</Link>
          <span className="mx-2">/</span>
          <Link href={`/products?category=${product.category}`} className="hover:text-foreground capitalize">
            {product.category}
          </Link>
          <span className="mx-2">/</span>
          <span>{product.name}</span>
        </nav>

        <div className="grid grid-2 gap-12">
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
                  className="rounded-lg"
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
          <div>
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-3xl font-bold">{product.name}</h1>
                <p className="text-muted capitalize">{product.category}</p>
              </div>
              {totalStock > 0 ? (
                <span className="badge badge-green">In Stock</span>
              ) : (
                <span className="badge badge-red">Out of Stock</span>
              )}
            </div>

            <div className="text-2xl font-bold mb-6">
              ${minPrice.toFixed(2)}
              {maxPrice > minPrice && (
                <span className="text-muted font-normal"> - ${maxPrice.toFixed(2)}</span>
              )}
            </div>

            <p className="text-muted mb-8">{product.description}</p>

            {/* Size selector */}
            <div className="mb-8">
              <h3 className="font-semibold mb-3">Select Size</h3>
              <div className="flex flex-wrap gap-2">
                {variants.map(variant => (
                  <div
                    key={variant.id}
                    className={`card py-2 px-4 text-center min-w-[80px] ${
                      variant.stock === 0 ? 'opacity-50' : 'cursor-pointer hover:border-gold'
                    }`}
                  >
                    <div className="font-medium">{variant.size}</div>
                    <div className="text-xs text-muted">
                      ${Number(variant.price).toFixed(2)}
                    </div>
                    <div className={`text-xs mt-1 ${variant.stock > 5 ? 'text-green-600' : variant.stock > 0 ? 'text-gold' : 'text-red-500'}`}>
                      {variant.stock > 5 ? 'In Stock' : variant.stock > 0 ? `${variant.stock} left` : 'Out of Stock'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Add to cart (demo only) */}
            <div className="mb-8">
              <button className="btn btn-primary w-full" disabled>
                Add to Cart (Demo)
              </button>
              <p className="text-xs text-muted text-center mt-2">
                Sign in through the CAP door to add items to your cart
              </p>
            </div>

            {/* CAP info */}
            <div className="card bg-gray-50 dark:bg-gray-800/50">
              <h3 className="font-semibold mb-2">Ask the Concierge</h3>
              <p className="text-sm text-muted mb-3">
                AI agents can ask about this product through our CAP door:
              </p>
              <code className="text-sm block bg-gray-100 dark:bg-gray-700 p-3 rounded">
                "Is the {product.name} available in size 10?"
              </code>
              <Link href="/try" className="btn btn-secondary mt-4 w-full">
                Try the CAP Door
              </Link>
            </div>
          </div>
        </div>

        {/* Policies */}
        <div className="grid grid-3 gap-6 mt-16">
          <Link href="/policies/shipping" className="card card-hover">
            <h3 className="font-semibold mb-2">Free Shipping</h3>
            <p className="text-sm text-muted">On orders over $75</p>
          </Link>
          <Link href="/policies/returns" className="card card-hover">
            <h3 className="font-semibold mb-2">60-Day Returns</h3>
            <p className="text-sm text-muted">No questions asked</p>
          </Link>
          <Link href="/policies/warranty" className="card card-hover">
            <h3 className="font-semibold mb-2">Lifetime Warranty</h3>
            <p className="text-sm text-muted">On manufacturing defects</p>
          </Link>
        </div>
      </div>
    </div>
  )
}
