import Link from 'next/link'
import { notFound } from 'next/navigation'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'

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

function markdownToHtml(markdown: string): string {
  return markdown
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(?!<[hul])/gm, '')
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

  const policyLinks = [
    { slug: 'shipping', title: 'Shipping' },
    { slug: 'returns', title: 'Returns' },
    { slug: 'warranty', title: 'Warranty' },
    { slug: 'faq', title: 'FAQ' },
    { slug: 'about', title: 'About' },
  ]

  return (
    <div className="py-8">
      <div className="container">
        <div className="flex gap-8">
          {/* Sidebar */}
          <aside className="w-48 flex-shrink-0">
            <nav className="sticky top-8">
              <h3 className="font-semibold mb-4">Policies</h3>
              <ul className="flex flex-col gap-2 text-sm">
                {policyLinks.map(link => (
                  <li key={link.slug}>
                    <Link
                      href={`/policies/${link.slug}`}
                      className={`block py-1 ${slug === link.slug ? 'text-gold font-medium' : 'text-muted hover:text-foreground'}`}
                    >
                      {link.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          {/* Content */}
          <article className="flex-1 max-w-2xl">
            <div className="policy-content">
              <div dangerouslySetInnerHTML={{ __html: markdownToHtml(page.content) }} />
            </div>

            {/* CAP info */}
            <div className="card bg-gray-50 dark:bg-gray-800/50 mt-12">
              <h3 className="font-semibold mb-2">Ask the Concierge</h3>
              <p className="text-sm text-muted mb-3">
                AI agents can ask about our policies through the CAP door:
              </p>
              <code className="text-sm block bg-gray-100 dark:bg-gray-700 p-3 rounded">
                "What is Harbor Goods' {page.title.toLowerCase().replace('policy', '').trim()} policy?"
              </code>
              <Link href="/try" className="btn btn-secondary mt-4">
                Try the CAP Door
              </Link>
            </div>
          </article>
        </div>
      </div>
    </div>
  )
}
