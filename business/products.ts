/**
 * Harbor Goods Product Catalog
 * 
 * Edit this file to customize your store's products.
 * Each product has variants with sizes and stock.
 * Images from Unsplash with photographer credits.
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
}

export const products: Product[] = [
  // FOOTWEAR
  {
    id: 'trail-runner-pro',
    name: 'Trail Runner Pro',
    description: 'Lightweight trail running shoe with aggressive grip. Breathable mesh upper, EVA midsole, and Vibram outsole.',
    category: 'footwear',
    basePrice: 139.00,
    imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Domino', username: 'dominostudio' },
    variants: [
      { size: '8', price: 139.00, stock: 5 },
      { size: '9', price: 139.00, stock: 8 },
      { size: '10', price: 139.00, stock: 12 },
      { size: '11', price: 139.00, stock: 6 },
      { size: '12', price: 139.00, stock: 3 },
    ],
  },
  {
    id: 'cloud-stride',
    name: 'Cloud Stride',
    description: 'All-day comfort walking shoe with cloud-like cushioning. Perfect for travel and long days on your feet.',
    category: 'footwear',
    basePrice: 119.00,
    imageUrl: 'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Lefteris kallergis', username: 'lefterisk' },
    variants: [
      { size: '7', price: 119.00, stock: 4 },
      { size: '8', price: 119.00, stock: 10 },
      { size: '9', price: 119.00, stock: 15 },
      { size: '10', price: 119.00, stock: 8 },
      { size: '11', price: 119.00, stock: 2 },
    ],
  },
  {
    id: 'summit-hiker',
    name: 'Summit Hiker',
    description: 'Waterproof hiking boot with ankle support. Full-grain leather upper, Gore-Tex lining, and durable rubber sole.',
    category: 'footwear',
    basePrice: 189.00,
    imageUrl: 'https://images.unsplash.com/photo-1520219306100-ec4afeeefe58?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Paolo Nicolello', username: 'paul_nic' },
    variants: [
      { size: '8', price: 189.00, stock: 3 },
      { size: '9', price: 189.00, stock: 6 },
      { size: '10', price: 189.00, stock: 4 },
      { size: '11', price: 189.00, stock: 7 },
      { size: '12', price: 189.00, stock: 2 },
    ],
  },
  {
    id: 'everyday-trainer',
    name: 'Everyday Trainer',
    description: 'Versatile training shoe for gym and casual wear. Lightweight with responsive cushioning.',
    category: 'footwear',
    basePrice: 89.00,
    imageUrl: 'https://images.unsplash.com/photo-1606107557195-0e29a4b5b4aa?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Irene Kredenets', username: 'ikredenets' },
    variants: [
      { size: '8', price: 89.00, stock: 20 },
      { size: '9', price: 89.00, stock: 25 },
      { size: '10', price: 89.00, stock: 18 },
      { size: '11', price: 89.00, stock: 12 },
      { size: '12', price: 89.00, stock: 8 },
    ],
  },

  // APPAREL
  {
    id: 'merino-base-layer',
    name: 'Merino Base Layer',
    description: 'Soft merino wool base layer. Temperature regulating, moisture-wicking, and odor-resistant.',
    category: 'apparel',
    basePrice: 79.00,
    imageUrl: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'anomaly', username: 'anomaly' },
    variants: [
      { size: 'S', price: 79.00, stock: 10 },
      { size: 'M', price: 79.00, stock: 15 },
      { size: 'L', price: 79.00, stock: 12 },
      { size: 'XL', price: 79.00, stock: 8 },
    ],
  },
  {
    id: 'rain-shell',
    name: 'Lightweight Rain Shell',
    description: 'Packable waterproof jacket. Fully seam-sealed, breathable membrane, weighs just 8oz.',
    category: 'apparel',
    basePrice: 149.00,
    imageUrl: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Tobias Tullius', username: 'tobiastu' },
    variants: [
      { size: 'S', price: 149.00, stock: 6 },
      { size: 'M', price: 149.00, stock: 10 },
      { size: 'L', price: 149.00, stock: 8 },
      { size: 'XL', price: 149.00, stock: 4 },
    ],
  },
  {
    id: 'hiking-pants',
    name: 'Stretch Hiking Pants',
    description: 'Durable hiking pants with 4-way stretch. Quick-dry fabric, zip pockets, UPF 50+ protection.',
    category: 'apparel',
    basePrice: 99.00,
    imageUrl: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Fábio Lucas', username: 'fabiolucas_foto' },
    variants: [
      { size: '30', price: 99.00, stock: 7 },
      { size: '32', price: 99.00, stock: 12 },
      { size: '34', price: 99.00, stock: 15 },
      { size: '36', price: 99.00, stock: 8 },
      { size: '38', price: 99.00, stock: 4 },
    ],
  },
  {
    id: 'down-vest',
    name: 'Packable Down Vest',
    description: '800-fill down vest. Lightweight, compressible, and warm. Perfect layering piece.',
    category: 'apparel',
    basePrice: 129.00,
    imageUrl: 'https://images.unsplash.com/photo-1495121605193-b116b5b9c5fe?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Mnz', username: 'mnzoutfits' },
    variants: [
      { size: 'S', price: 129.00, stock: 5 },
      { size: 'M', price: 129.00, stock: 9 },
      { size: 'L', price: 129.00, stock: 7 },
      { size: 'XL', price: 129.00, stock: 3 },
    ],
  },

  // ACCESSORIES
  {
    id: 'trail-cap',
    name: 'Trail Running Cap',
    description: 'Lightweight running cap with mesh panels. Quick-dry, reflective accents, adjustable fit.',
    category: 'accessories',
    basePrice: 32.00,
    imageUrl: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Joshua Rondeau', username: 'liferondeau' },
    variants: [
      { size: 'One Size', price: 32.00, stock: 25 },
    ],
  },
  {
    id: 'merino-socks',
    name: 'Merino Hiking Socks',
    description: 'Cushioned merino wool socks. Reinforced heel and toe, seamless construction.',
    category: 'accessories',
    basePrice: 24.00,
    imageUrl: 'https://images.unsplash.com/photo-1586350977771-b3b0abd50c82?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Gabrielle Henderson', username: 'gabriellehenderson' },
    variants: [
      { size: 'S (6-8)', price: 24.00, stock: 30 },
      { size: 'M (8-10)', price: 24.00, stock: 40 },
      { size: 'L (10-12)', price: 24.00, stock: 35 },
    ],
  },
  {
    id: 'hydration-belt',
    name: 'Hydration Belt',
    description: 'Running belt with two 10oz bottles. Secure phone pocket, reflective trim, bounce-free fit.',
    category: 'accessories',
    basePrice: 45.00,
    imageUrl: 'https://images.unsplash.com/photo-1571008887538-b36bb32f4571?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Malik Skydsgaard', username: 'malikskyds' },
    variants: [
      { size: 'S/M (28-34")', price: 45.00, stock: 12 },
      { size: 'L/XL (34-40")', price: 45.00, stock: 10 },
    ],
  },

  // GEAR
  {
    id: 'day-pack-25',
    name: 'Day Pack 25L',
    description: 'Versatile daypack for hiking and travel. Hydration compatible, rain cover included, ventilated back panel.',
    category: 'gear',
    basePrice: 89.00,
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Scott Goodwill', username: 'sgoodgood' },
    variants: [
      { size: 'One Size', price: 89.00, stock: 15 },
    ],
  },
  {
    id: 'trekking-poles',
    name: 'Carbon Trekking Poles',
    description: 'Ultralight carbon fiber poles. Collapsible to 15", cork grips, interchangeable baskets.',
    category: 'gear',
    basePrice: 129.00,
    imageUrl: 'https://images.unsplash.com/photo-1551632436-cbf8dd35adfa?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Martin Jernberg', username: 'martinjernberg' },
    variants: [
      { size: 'Pair', price: 129.00, stock: 8 },
    ],
  },
  {
    id: 'headlamp-pro',
    name: 'Headlamp Pro 500',
    description: '500 lumen rechargeable headlamp. Red night mode, 40hr runtime, IPX7 waterproof.',
    category: 'gear',
    basePrice: 59.00,
    imageUrl: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Scott Goodwill', username: 'sgoodgood' },
    variants: [
      { size: 'One Size', price: 59.00, stock: 20 },
    ],
  },
  {
    id: 'first-aid-kit',
    name: 'Trail First Aid Kit',
    description: 'Compact first aid kit for day hikes. Includes bandages, antiseptic, blister care, and emergency whistle.',
    category: 'gear',
    basePrice: 29.00,
    imageUrl: 'https://images.unsplash.com/photo-1603398938378-e54eab446dde?w=800&q=80&auto=format&fit=crop',
    imageCredit: { name: 'Roger Brown', username: 'roger3010' },
    variants: [
      { size: 'One Size', price: 29.00, stock: 30 },
    ],
  },
]

export const categories = [
  { id: 'footwear', name: 'Footwear', description: 'Trail runners, hikers, and everyday shoes' },
  { id: 'apparel', name: 'Apparel', description: 'Base layers, shells, and outerwear' },
  { id: 'accessories', name: 'Accessories', description: 'Hats, socks, and belts' },
  { id: 'gear', name: 'Gear', description: 'Packs, poles, and essentials' },
]
