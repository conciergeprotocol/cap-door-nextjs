import { MetadataRoute } from 'next'
import { doorOrigin } from '@/lib/cap'

export default async function robots(): Promise<MetadataRoute.Robots> {
  const baseUrl = await doorOrigin()

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/oauth/', '/cap/'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
