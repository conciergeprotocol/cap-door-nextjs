import { ImageResponse } from 'next/og'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { products as productData } from '@/business/products'

export const runtime = 'nodejs'

export const alt = 'Product - Harbor Goods'
export const size = {
  width: 1200,
  height: 630,
}

export const contentType = 'image/png'

type DbProduct = {
  id: string
  name: string
  description: string
  category: string
  base_price: string
}

type Variant = {
  price: string
}

export default async function ProductOGImage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  
  await ensureSeeded()

  const productResult = await query<DbProduct>(`
    SELECT id, name, description, category, base_price FROM products WHERE id = $1
  `, [id])

  if (productResult.rows.length === 0) {
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#182746',
            color: 'white',
            fontSize: '48px',
          }}
        >
          Product Not Found
        </div>
      ),
      { ...size }
    )
  }

  const dbProduct = productResult.rows[0]
  const productInfo = productData.find(p => p.id === id)
  const imageUrl = productInfo?.imageUrl

  const variantResult = await query<Variant>(`
    SELECT MIN(price) as price FROM variants WHERE product_id = $1
  `, [id])

  const price = variantResult.rows[0]?.price 
    ? `$${Number(variantResult.rows[0].price).toFixed(2)}`
    : ''

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: 'linear-gradient(135deg, #182746 0%, #0f1a2e 100%)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Product Image */}
        <div
          style={{
            display: 'flex',
            width: '50%',
            height: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '40px',
          }}
        >
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={dbProduct.name}
              width={500}
              height={500}
              style={{
                objectFit: 'cover',
                borderRadius: '16px',
              }}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                width: '400px',
                height: '400px',
                background: 'rgba(255,255,255,0.1)',
                borderRadius: '16px',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                width="120"
                height="120"
                viewBox="0 0 32 32"
                fill="none"
              >
                <circle
                  cx="16"
                  cy="16"
                  r="13"
                  stroke="white"
                  strokeWidth="2"
                  fill="none"
                />
                <circle cx="16" cy="16" r="4" fill="#DFA75C" />
              </svg>
            </div>
          )}
        </div>

        {/* Product Info */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            width: '50%',
            padding: '60px',
          }}
        >
          {/* Category */}
          <div
            style={{
              display: 'flex',
              fontSize: '18px',
              fontWeight: 500,
              color: '#DFA75C',
              textTransform: 'uppercase',
              letterSpacing: '2px',
              marginBottom: '16px',
            }}
          >
            {dbProduct.category}
          </div>

          {/* Name */}
          <div
            style={{
              display: 'flex',
              fontSize: '56px',
              fontWeight: 700,
              color: 'white',
              lineHeight: 1.1,
              marginBottom: '24px',
            }}
          >
            {dbProduct.name}
          </div>

          {/* Price */}
          {price && (
            <div
              style={{
                display: 'flex',
                fontSize: '36px',
                fontWeight: 600,
                color: 'white',
                marginBottom: '32px',
              }}
            >
              {price}
            </div>
          )}

          {/* Description */}
          <div
            style={{
              display: 'flex',
              fontSize: '20px',
              color: 'rgba(255, 255, 255, 0.7)',
              lineHeight: 1.5,
              maxWidth: '400px',
            }}
          >
            {dbProduct.description && dbProduct.description.length > 150 
              ? dbProduct.description.slice(0, 150) + '...'
              : dbProduct.description}
          </div>

          {/* Official CAP Badge - scaled to ~400px wide */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              borderRadius: '10px',
              overflow: 'hidden',
              border: '2px solid rgba(255, 255, 255, 0.2)',
              marginTop: '40px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '110px',
                height: '55px',
                background: '#1c1c1e',
                fontSize: '28px',
                fontWeight: 700,
                color: '#dfa75c',
              }}
            >
              CAP
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '290px',
                height: '55px',
                background: '#0b0b0c',
                fontSize: '28px',
                fontWeight: 700,
                color: '#d1d5db',
                borderLeft: '2px solid rgba(255, 255, 255, 0.2)',
              }}
            >
              Agents welcome
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
