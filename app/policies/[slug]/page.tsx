import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { Markdown } from '@/components/Markdown'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Page = {
  id: string
  title: string
  slug: string
  content: string
  page_type: string
  updated_at: Date
}

type Params = Promise<{ slug: string }>

const policyLinks = [
  { slug: 'shipping', title: 'Shipping', description: 'How Harbor Goods ships an order, and when it arrives.' },
  { slug: 'returns', title: 'Returns', description: 'How to send an item back to Harbor Goods.' },
  { slug: 'warranty', title: 'Warranty', description: 'What the Harbor Goods warranty covers.' },
  { slug: 'faq', title: 'FAQ', description: 'Answers to common questions about Harbor Goods.' },
  { slug: 'about', title: 'About', description: 'What Harbor Goods is, and how the door works.' },
]

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params
  const page = policyLinks.find((item) => item.slug === slug)
  if (!page) return { title: 'Not found' }
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: `/policies/${slug}` },
    openGraph: { url: `/policies/${slug}` },
  }
}

export default async function PolicyPage({
  params,
}: {
  params: Params
}) {
  const { slug } = await params
  
  try {
    await ensureSeeded()
  } catch (err) {
    console.error('Seed error:', err)
  }

  let page: Page | null = null

  try {
    const result = await query<Page>(`
      SELECT * FROM pages WHERE slug = $1
    `, [slug])

    if (result.rows.length === 0) {
      notFound()
    }

    page = result.rows[0]
  } catch (err) {
    console.error('Query error:', err)
    notFound()
  }

  if (!page) {
    notFound()
  }

  return (
    <div className="policy-layout">
      {/* Sidebar */}
      <aside className="policy-sidebar">
        <nav className="policy-nav">
          {policyLinks.map(link => (
            <Link
              key={link.slug}
              href={`/policies/${link.slug}`}
              className={`policy-nav-link ${slug === link.slug ? 'active' : ''}`}
            >
              {link.title}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Content */}
      <article className="policy-main">
        <div className="policy-content">
          <Markdown content={page.content} />
        </div>

        {/* CAP info */}
        <div className="product-ask-card mt-8">
          <h3>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
              <circle cx="12" cy="12" r="10"/>
              <path d="M9 9a3 3 0 115.4 1.8L12 13m0 4h.01"/>
            </svg>
            Ask the Concierge
          </h3>
          <p>AI agents can ask about our policies through the CAP door:</p>
          <div className="product-example-questions">
            <Link href={`/try?q=${encodeURIComponent(`What is your ${page.title.toLowerCase().replace('policy', '').trim()} policy?`)}`}>
              <button className="example-question-btn">
                "What is your {page.title.toLowerCase().replace('policy', '').trim()} policy?"
              </button>
            </Link>
          </div>
        </div>
      </article>
    </div>
  )
}
