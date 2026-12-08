import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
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
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  )
}
