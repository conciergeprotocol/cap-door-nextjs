'use client'

import Image from 'next/image'
import Link from 'next/link'

export type CapProductCard = {
  type: 'product'
  title: string
  url: string
  price?: string
  image?: string
  stock?: string
  size?: string
  description?: string
}

export type CapCard = CapProductCard | { type: string; [key: string]: unknown }

type ProductCardProps = {
  card: CapProductCard
}

export function ProductCard({ card }: ProductCardProps) {
  const isInStock = card.stock?.toLowerCase().includes('stock') && !card.stock?.toLowerCase().includes('out')
  
  return (
    <Link 
      href={card.url} 
      target="_blank"
      rel="noopener noreferrer"
      className="cap-product-card"
    >
      <div className="cap-product-image">
        {card.image ? (
          <Image
            src={card.image}
            alt={card.title}
            fill
            sizes="80px"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <div className="cap-product-placeholder">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <path d="M21 15l-5-5L5 21"/>
            </svg>
          </div>
        )}
      </div>
      <div className="cap-product-info">
        <div className="cap-product-name">{card.title}</div>
        {card.size && <div className="cap-product-size">Size: {card.size}</div>}
        <div className="cap-product-meta">
          {card.price && <span className="cap-product-price">{card.price}</span>}
          {card.stock && (
            <span className={`cap-product-stock ${isInStock ? 'in-stock' : 'out-of-stock'}`}>
              {card.stock}
            </span>
          )}
        </div>
      </div>
    </Link>
  )
}

type CardListProps = {
  cards: CapCard[]
}

export function CardList({ cards }: CardListProps) {
  const productCards = cards.filter((c): c is CapProductCard => c.type === 'product')
  
  if (productCards.length === 0) return null
  
  return (
    <div className="cap-cards-list">
      {productCards.map((card, i) => (
        <ProductCard key={i} card={card} />
      ))}
    </div>
  )
}
