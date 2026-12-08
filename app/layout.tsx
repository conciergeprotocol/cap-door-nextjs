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

function getBaseUrl(): string {
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`
  }
  return 'http://localhost:3000'
}

export async function generateMetadata(): Promise<Metadata> {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  const proto = headersList.get('x-forwarded-proto') || 'https'
  const requestUrl = `${proto}://${host}`
  const baseUrl = getBaseUrl()

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: 'Harbor Goods - Outdoor Gear',
      template: '%s · Harbor Goods',
    },
    description: 'Quality outdoor gear with a CAP door. Ask our AI concierge, sign in to manage orders, and shop with confidence.',
    keywords: ['outdoor gear', 'hiking', 'camping', 'CAP', 'AI shopping', 'Harbor Goods'],
    authors: [{ name: 'Harbor Goods' }],
    creator: 'Harbor Goods',
    publisher: 'Harbor Goods',
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    alternates: {
      canonical: requestUrl,
    },
    openGraph: {
      title: 'Harbor Goods',
      description: 'Quality outdoor gear with a CAP door. Ask our AI concierge about products, policies, and orders.',
      url: baseUrl,
      siteName: 'Harbor Goods',
      locale: 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Harbor Goods',
      description: 'Quality outdoor gear with a CAP door.',
    },
    icons: {
      icon: [
        { url: '/icon.svg', type: 'image/svg+xml' },
        { url: '/icon', type: 'image/png', sizes: '32x32' },
      ],
      apple: '/apple-icon',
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
