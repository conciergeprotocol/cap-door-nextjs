import { MetadataRoute } from 'next'
import { query } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { doorOrigin } from '@/lib/cap'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = await doorOrigin()

  await ensureSeeded()

  const productsResult = await query<{ id: string }>(`
    SELECT id FROM products ORDER BY name
  `)

  const policyPages = ['shipping', 'returns', 'warranty', 'faq']

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/products`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/try`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    ...policyPages.map((slug) => ({
      url: `${baseUrl}/policies/${slug}`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ]

  const productPages: MetadataRoute.Sitemap = productsResult.rows.map((product) => ({
    url: `${baseUrl}/products/${product.id}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.7,
  }))

  return [...staticPages, ...productPages]
}
