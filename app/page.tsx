import Link from 'next/link'
import Image from 'next/image'
import { headers } from 'next/headers'
import { heroImage, products } from '@/business/products'

export default async function Home() {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  const proto = headersList.get('x-forwarded-proto') || 'https'
  const baseUrl = `${proto}://${host}`

  const featuredProducts = products.slice(0, 4)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Harbor Goods',
    description: 'Quality outdoor gear with a CAP door. Ask our AI concierge about products, policies, and orders.',
    url: baseUrl,
    logo: `${baseUrl}/icon`,
    sameAs: [],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      url: `${baseUrl}/try`,
    },
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Hero Section with Background Image */}
      <section className="hero-section">
        <div className="hero-image">
          <Image
            src={heroImage.url}
            alt="Outdoor adventure"
            fill
            priority
            style={{ objectFit: 'cover' }}
          />
          <div className="hero-overlay" />
        </div>
        <div className="container hero-content">
          <div className="max-w-2xl">
            <div className="badge badge-gold mb-4">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="mr-1">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                <circle cx="12" cy="12" r="3" fill="currentColor"/>
              </svg>
              CAP-Enabled Store
            </div>
            <h1 className="text-4xl font-bold mb-4" style={{ textShadow: '0 2px 4px rgba(0,0,0,0.3)' }}>
              Quality outdoor gear.
              <br />
              <span className="text-gold">With a concierge.</span>
            </h1>
            <p className="text-lg mb-6" style={{ color: 'rgba(255,255,255,0.9)', textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}>
              Harbor Goods is a demo store showing the three pillars of the Concierge Agent Protocol: 
              Ask questions, Sign in for account access, and Act with confirmation.
            </p>
            <div className="flex gap-4">
              <Link href="/try" className="btn btn-gold">
                Try the CAP Door
              </Link>
              <Link href="/products" className="btn" style={{ background: 'rgba(255,255,255,0.9)', color: '#182746' }}>
                Browse Products
              </Link>
            </div>
          </div>
        </div>
        <div className="hero-credit">
          Photo by{' '}
          <a href={`https://unsplash.com/@${heroImage.credit.username}?utm_source=harbor_goods&utm_medium=referral`} target="_blank" rel="noopener">
            {heroImage.credit.name}
          </a>{' '}
          on{' '}
          <a href="https://unsplash.com/?utm_source=harbor_goods&utm_medium=referral" target="_blank" rel="noopener">
            Unsplash
          </a>
        </div>
      </section>

      {/* Three Pillars */}
      <section className="py-16">
        <div className="container">
          <h2 className="text-2xl font-semibold mb-8">The Three Pillars of CAP</h2>
          <div className="grid grid-3 gap-6">
            <div className="card">
              <div className="text-gold font-mono text-sm mb-2">01</div>
              <h3 className="font-semibold text-lg mb-2">Ask</h3>
              <p className="text-muted text-sm mb-4">
                Agents ask about products, prices, stock, and policies. The concierge answers from real data with links.
              </p>
              <div className="bg-gray-100 dark:bg-gray-800 rounded p-3 text-sm font-mono">
                "Trail shoe in size 10, in stock, under $150"
              </div>
            </div>
            <div className="card">
              <div className="text-gold font-mono text-sm mb-2">02</div>
              <h3 className="font-semibold text-lg mb-2">Sign In</h3>
              <p className="text-muted text-sm mb-4">
                OAuth login lets a signed-in agent see order history and manage the cart. Data stays private.
              </p>
              <div className="bg-gray-100 dark:bg-gray-800 rounded p-3 text-sm font-mono">
                "Where is my order?"
              </div>
            </div>
            <div className="card">
              <div className="text-gold font-mono text-sm mb-2">03</div>
              <h3 className="font-semibold text-lg mb-2">Act</h3>
              <p className="text-muted text-sm mb-4">
                With write access, agents can add to cart and place orders. Purchases wait for human confirmation.
              </p>
              <div className="bg-gray-100 dark:bg-gray-800 rounded p-3 text-sm font-mono">
                "Add the Trail Runner Pro in size 10 to my cart"
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="py-16 border-t">
        <div className="container">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-2xl font-semibold">Featured Gear</h2>
            <Link href="/products" className="text-gold hover:opacity-80">
              View all →
            </Link>
          </div>
          <div className="grid grid-4 gap-6">
            {featuredProducts.map(product => (
              <Link key={product.id} href={`/products/${product.id}`} className="card card-hover product-card">
                <div className="product-image-wrapper">
                  <Image
                    src={product.imageUrl}
                    alt={product.name}
                    fill
                    sizes="(max-width: 768px) 100vw, 25vw"
                    style={{ objectFit: 'cover' }}
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-semibold mb-1">{product.name}</h3>
                  <p className="text-sm text-muted line-clamp-2 mb-2">{product.description}</p>
                  <div className="flex justify-between items-center">
                    <span className="font-semibold">${product.basePrice.toFixed(2)}</span>
                    <span className="badge badge-green text-xs">In Stock</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Shop by Category */}
      <section className="py-16 border-t">
        <div className="container">
          <h2 className="text-2xl font-semibold mb-8">Shop by Category</h2>
          <div className="grid grid-4 gap-6">
            {[
              { id: 'footwear', name: 'Footwear', desc: 'Trail runners, hikers, and everyday shoes', icon: '👟' },
              { id: 'apparel', name: 'Apparel', desc: 'Base layers, shells, and outerwear', icon: '🧥' },
              { id: 'accessories', name: 'Accessories', desc: 'Hats, socks, and belts', icon: '🧢' },
              { id: 'gear', name: 'Gear', desc: 'Packs, poles, and essentials', icon: '🎒' },
            ].map(cat => (
              <Link key={cat.id} href={`/products?category=${cat.id}`} className="card card-hover">
                <div className="text-3xl mb-3">{cat.icon}</div>
                <h3 className="font-semibold mb-1">{cat.name}</h3>
                <p className="text-sm text-muted">{cat.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* CAP Info */}
      <section className="py-16 border-t">
        <div className="container">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="text-2xl font-semibold mb-4">What is CAP?</h2>
            <p className="text-muted mb-6">
              The Concierge Agent Protocol lets AI agents do business with companies directly. 
              Instead of scraping pages and filling forms, agents ask a concierge that answers 
              from real data, respects privacy, and confirms actions.
            </p>
            <div className="flex justify-center gap-4">
              <a 
                href="https://conciergeprotocol.org" 
                target="_blank" 
                rel="noopener" 
                className="btn btn-secondary"
              >
                Learn More
              </a>
              <Link href={`${baseUrl}/agent.txt`} className="btn btn-secondary">
                View agent.txt
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-16 border-t bg-gray-50 dark:bg-gray-800/50">
        <div className="container">
          <div className="grid grid-3 gap-8 text-center">
            <div>
              <div className="text-3xl font-bold text-gold">78%</div>
              <div className="text-muted text-sm mt-1">lower cost than fetching the site</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-gold">85%</div>
              <div className="text-muted text-sm mt-1">lower cost than browsing it</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-gold">74%</div>
              <div className="text-muted text-sm mt-1">fewer steps than browsing</div>
            </div>
          </div>
          <p className="text-center text-xs text-muted mt-6">
            50 tasks run three times on one synthetic store. Not a guarantee for every site.
          </p>
        </div>
      </section>
    </>
  )
}
