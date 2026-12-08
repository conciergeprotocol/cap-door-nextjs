/**
 * Sample catalog. Replace these products, or stop reading this file and
 * query the store you already have from business/tools.ts.
 */

export type Product = {
  id: string
  name: string
  description: string
  category: 'footwear' | 'apparel' | 'accessories' | 'gear'
  basePrice: number
  imageUrl: string
  imageCredit?: {
    name: string
    username: string
  }
  variants: Variant[]
}

export type Variant = {
  size: string
  price: number
  stock: number
}

export const heroImage = {
  url: 'https://images.unsplash.com/photo-1551632811-561732d1e306?w=1600&q=80&auto=format&fit=crop',
  credit: { name: 'Toomas Tartes', username: 'toomastartes' },
  description: 'Hikers with backpacks climbing rocky mountain trail in misty conditions',
}

export const products: Product[] = [
  {
    id: 'trail-runner-pro',
    name: 'Trail Runner Pro',
    description: 'Lightweight trail running shoe with aggressive grip. Breathable mesh upper, EVA midsole, and Vibram outsole.',
    category: 'footwear',
    basePrice: 139.00,
    imageUrl: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Fitsum Admasu', username: 'fitsumtip' },
    variants: [
      { size: '8', price: 139.00, stock: 5 },
      { size: '9', price: 139.00, stock: 8 },
      { size: '10', price: 139.00, stock: 12 },
      { size: '11', price: 139.00, stock: 6 },
      { size: '12', price: 139.00, stock: 3 },
    ],
  },
  {
    id: 'rain-shell',
    name: 'Lightweight Rain Shell',
    description: 'Packable waterproof jacket. Fully seam-sealed, breathable membrane, weighs just 8oz.',
    category: 'apparel',
    basePrice: 149.00,
    imageUrl: 'https://images.unsplash.com/photo-1428592953211-077101b2021b?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Reza Hasannia', username: 'rezahasannia' },
    variants: [
      { size: 'S', price: 149.00, stock: 6 },
      { size: 'M', price: 149.00, stock: 10 },
      { size: 'L', price: 149.00, stock: 8 },
      { size: 'XL', price: 149.00, stock: 4 },
    ],
  },
  {
    id: 'merino-socks',
    name: 'Merino Hiking Socks',
    description: 'Cushioned merino wool socks. Reinforced heel and toe, seamless construction.',
    category: 'accessories',
    basePrice: 24.00,
    imageUrl: 'https://images.unsplash.com/photo-1486915309851-b0cc1f8a0084?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Toa Heftiba', username: 'heftiba' },
    variants: [
      { size: 'S (6-8)', price: 24.00, stock: 30 },
      { size: 'M (8-10)', price: 24.00, stock: 40 },
      { size: 'L (10-12)', price: 24.00, stock: 35 },
    ],
  },
  {
    id: 'day-pack-25',
    name: 'Day Pack 25L',
    description: 'Versatile 25 liter daypack, 18 x 11 x 8 in (46 x 28 x 20 cm). Hydration compatible, rain cover included, ventilated back panel.',
    category: 'gear',
    basePrice: 89.00,
    imageUrl: 'https://images.unsplash.com/photo-1501555088652-021faa106b9b?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Holly Mandarich', username: 'hollymandarich' },
    variants: [
      { size: 'One Size', price: 89.00, stock: 15 },
    ],
  },
  {
    id: 'headlamp-pro',
    name: 'Headlamp Pro 500',
    description: '500 lumen rechargeable headlamp. Red night mode, 40hr runtime, IPX7 waterproof.',
    category: 'gear',
    basePrice: 59.00,
    imageUrl: 'https://images.unsplash.com/photo-1517824806704-9040b037703b?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Patrick Hendry', username: 'worldsbetweenlines' },
    variants: [
      { size: 'One Size', price: 59.00, stock: 20 },
    ],
  },
]

/** Compact catalog for the concierge prompt. The model uses this to recognize products. Stock still comes from the tools. */
export function catalogText(baseUrl = ''): string {
  return products.map((product) => {
    const sizes = product.variants.map((variant) => `${variant.size} ($${variant.price.toFixed(2)})`).join(', ')
    const url = baseUrl ? ` ${baseUrl}/products/${product.id}` : ''
    return `- ${product.name} (id: ${product.id}, ${product.category}). ${product.description} Sizes: ${sizes}.${url}`
  }).join('\n')
}

export const categories = [
  { id: 'footwear', name: 'Footwear', description: 'Trail runners, hikers, and everyday shoes' },
  { id: 'apparel', name: 'Apparel', description: 'Base layers, shells, and outerwear' },
  { id: 'accessories', name: 'Accessories', description: 'Hats, socks, and belts' },
  { id: 'gear', name: 'Gear', description: 'Packs, poles, and essentials' },
]
