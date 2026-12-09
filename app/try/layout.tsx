import type { Metadata } from 'next'

export const runtime = 'nodejs'

export const metadata: Metadata = {
  title: 'Try the door',
  description: 'Ask Harbor Goods about products, shipping, and orders through the Concierge Agent Protocol.',
  alternates: { canonical: '/try' },
  openGraph: { url: '/try' },
}

export default function TryLayout({ children }: { children: React.ReactNode }) {
  return children
}
