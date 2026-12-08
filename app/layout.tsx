import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import './globals.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#171717' },
  ],
}

export async function generateMetadata(): Promise<Metadata> {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  const proto = headersList.get('x-forwarded-proto') || 'https'
  const baseUrl = `${proto}://${host}`

  return {
    title: {
      default: 'Harbor Goods - Outdoor Gear',
      template: '%s | Harbor Goods',
    },
    description: 'Quality outdoor gear with a CAP door. Ask our AI concierge, sign in to manage orders, and shop with confidence.',
    metadataBase: new URL(baseUrl),
    openGraph: {
      title: 'Harbor Goods',
      description: 'Quality outdoor gear with a CAP door. Ask our AI concierge about products, policies, and orders.',
      url: baseUrl,
      siteName: 'Harbor Goods',
      images: [{ url: '/og-image.png', width: 1200, height: 630 }],
      locale: 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Harbor Goods',
      description: 'Quality outdoor gear with a CAP door.',
      images: ['/og-image.png'],
    },
    icons: {
      icon: '/favicon.ico',
    },
    other: {
      Link: `<${baseUrl}/agent.txt>; rel="agent"`,
    },
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  const proto = headersList.get('x-forwarded-proto') || 'https'
  const agentTxtUrl = `${proto}://${host}/agent.txt`

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="agent" href={agentTxtUrl} />
      </head>
      <body>
        <nav className="border-b py-4">
          <div className="container flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                <circle cx="12" cy="12" r="3" fill="#DFA75C"/>
              </svg>
              <span className="font-semibold">Harbor Goods</span>
            </Link>
            <div className="flex items-center gap-6 text-sm">
              <Link href="/products" className="text-muted hover:text-foreground">
                Products
              </Link>
              <Link href="/policies/faq" className="text-muted hover:text-foreground">
                FAQ
              </Link>
              <Link href="/try" className="btn btn-secondary">
                Try CAP
              </Link>
            </div>
          </div>
        </nav>
        
        <main>{children}</main>
        
        <footer className="border-t py-8 mt-16">
          <div className="container">
            <div className="grid grid-4 gap-8 mb-8">
              <div>
                <h4 className="font-semibold mb-4">Harbor Goods</h4>
                <p className="text-sm text-muted">
                  Quality outdoor gear with a CAP door.
                </p>
              </div>
              <div>
                <h4 className="font-semibold mb-4">Shop</h4>
                <ul className="text-sm text-muted flex flex-col gap-2">
                  <li><Link href="/products?category=footwear">Footwear</Link></li>
                  <li><Link href="/products?category=apparel">Apparel</Link></li>
                  <li><Link href="/products?category=gear">Gear</Link></li>
                </ul>
              </div>
              <div>
                <h4 className="font-semibold mb-4">Support</h4>
                <ul className="text-sm text-muted flex flex-col gap-2">
                  <li><Link href="/policies/shipping">Shipping</Link></li>
                  <li><Link href="/policies/returns">Returns</Link></li>
                  <li><Link href="/policies/warranty">Warranty</Link></li>
                </ul>
              </div>
              <div>
                <h4 className="font-semibold mb-4">CAP Door</h4>
                <ul className="text-sm text-muted flex flex-col gap-2">
                  <li><Link href="/agent.txt">agent.txt</Link></li>
                  <li><Link href="/try">Try It</Link></li>
                  <li><a href="https://conciergeprotocol.org" target="_blank" rel="noopener">About CAP</a></li>
                </ul>
              </div>
            </div>
            <div className="border-t pt-8 flex items-center justify-between text-sm text-muted">
              <p>© {new Date().getFullYear()} Harbor Goods. Demo store for CAP.</p>
              <a 
                href="https://conciergeprotocol.org" 
                target="_blank" 
                rel="noopener"
                className="flex items-center gap-2"
              >
                <img 
                  src="https://conciergeprotocol.org/badge.svg" 
                  alt="Agents welcome" 
                  width="100"
                  height="24"
                />
              </a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  )
}
