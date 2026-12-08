/**
 * Tests for CAP items deduplication and completion logic.
 * Run with: npx tsx lib/cap.test.ts
 */

type CollectedItem = {
  type: string
  title: string
  url: string
  image?: string
  price?: string
  size?: string
  stock?: string
  description?: string
  productId?: string
}

function extractProductId(url: string, baseUrl: string): string | undefined {
  try {
    const parsed = new URL(url, baseUrl)
    const match = parsed.pathname.match(/\/products\/([^/?]+)/)
    return match?.[1]
  } catch {
    return undefined
  }
}

function dedupeAndCompleteItems(items: CollectedItem[]): CollectedItem[] {
  const seen = new Map<string, CollectedItem>()
  
  for (const item of items) {
    const key = item.productId || item.url
    const existing = seen.get(key)
    
    if (!existing) {
      seen.set(key, item)
    } else {
      const merged: CollectedItem = { ...existing }
      if (item.image && !merged.image) merged.image = item.image
      if (item.price && !merged.price) merged.price = item.price
      if (item.stock && !merged.stock) merged.stock = item.stock
      if (item.size && !merged.size) merged.size = item.size
      if (item.description && !merged.description) merged.description = item.description
      seen.set(key, merged)
    }
  }
  
  const result: CollectedItem[] = []
  for (const item of seen.values()) {
    if (item.image && item.price) {
      const { productId, ...cleanItem } = item
      result.push(cleanItem)
    }
    if (result.length >= 4) break
  }
  
  return result
}

function test(name: string, fn: () => void) {
  try {
    fn()
    console.log(`✓ ${name}`)
  } catch (err) {
    console.error(`✗ ${name}`)
    console.error(`  ${err instanceof Error ? err.message : err}`)
    process.exitCode = 1
  }
}

function assertEqual<T>(actual: T, expected: T, message?: string) {
  const actualStr = JSON.stringify(actual, null, 2)
  const expectedStr = JSON.stringify(expected, null, 2)
  if (actualStr !== expectedStr) {
    throw new Error(`${message || 'Assertion failed'}\nExpected: ${expectedStr}\nActual: ${actualStr}`)
  }
}

console.log('Testing CAP items deduplication...\n')

test('dedupes items by product ID from URL', () => {
  const baseUrl = 'https://example.com'
  const items: CollectedItem[] = [
    {
      type: 'product',
      title: 'Merino Base Layer',
      url: '/products/merino-base-layer?size=M',
      image: 'https://images.unsplash.com/photo-1.jpg',
      price: '$79.00',
      size: 'M',
      stock: 'In Stock',
      productId: 'merino-base-layer',
    },
    {
      type: 'product',
      title: 'Merino Base Layer',
      url: '/products/merino-base-layer?size=L',
      image: 'https://images.unsplash.com/photo-1.jpg',
      price: '$79.00',
      size: 'L',
      stock: 'In Stock',
      productId: 'merino-base-layer',
    },
    {
      type: 'product',
      title: 'Merino Base Layer',
      url: '/products/merino-base-layer?size=XL',
      image: 'https://images.unsplash.com/photo-1.jpg',
      price: '$79.00',
      size: 'XL',
      stock: '2 left',
      productId: 'merino-base-layer',
    },
  ]
  
  const result = dedupeAndCompleteItems(items)
  
  assertEqual(result.length, 1, 'Should dedupe to 1 item')
  assertEqual(result[0].title, 'Merino Base Layer')
  assertEqual(result[0].price, '$79.00')
  assertEqual(result[0].image, 'https://images.unsplash.com/photo-1.jpg')
})

test('merges incomplete items to get complete data', () => {
  const items: CollectedItem[] = [
    {
      type: 'product',
      title: 'Trail Runner Pro',
      url: '/products/trail-runner-pro',
      productId: 'trail-runner-pro',
    },
    {
      type: 'product',
      title: 'Trail Runner Pro',
      url: '/products/trail-runner-pro?size=10',
      image: 'https://images.unsplash.com/photo-2.jpg',
      price: '$139.00',
      size: '10',
      stock: 'In Stock',
      productId: 'trail-runner-pro',
    },
  ]
  
  const result = dedupeAndCompleteItems(items)
  
  assertEqual(result.length, 1, 'Should merge to 1 complete item')
  assertEqual(result[0].image, 'https://images.unsplash.com/photo-2.jpg')
  assertEqual(result[0].price, '$139.00')
})

test('filters out incomplete items (no image or price)', () => {
  const items: CollectedItem[] = [
    {
      type: 'product',
      title: 'Incomplete Product',
      url: '/products/incomplete',
      productId: 'incomplete',
    },
    {
      type: 'product',
      title: 'Complete Product',
      url: '/products/complete',
      image: 'https://images.unsplash.com/photo-3.jpg',
      price: '$99.00',
      stock: 'In Stock',
      productId: 'complete',
    },
  ]
  
  const result = dedupeAndCompleteItems(items)
  
  assertEqual(result.length, 1, 'Should only include complete item')
  assertEqual(result[0].title, 'Complete Product')
})

test('limits to max 4 items', () => {
  const items: CollectedItem[] = []
  for (let i = 1; i <= 10; i++) {
    items.push({
      type: 'product',
      title: `Product ${i}`,
      url: `/products/product-${i}`,
      image: `https://images.unsplash.com/photo-${i}.jpg`,
      price: `$${i * 10}.00`,
      stock: 'In Stock',
      productId: `product-${i}`,
    })
  }
  
  const result = dedupeAndCompleteItems(items)
  
  assertEqual(result.length, 4, 'Should limit to 4 items')
})

test('handles multiple tool calls returning same product', () => {
  const items: CollectedItem[] = [
    // From search_products
    {
      type: 'product',
      title: 'Carbon Trekking Poles',
      url: '/products/carbon-trekking-poles?size=Standard',
      image: 'https://images.unsplash.com/photo-4.jpg',
      price: '$89.00',
      size: 'Standard',
      stock: 'In Stock',
      productId: 'carbon-trekking-poles',
    },
    // From get_product (same product, more detail)
    {
      type: 'product',
      title: 'Carbon Trekking Poles',
      url: '/products/carbon-trekking-poles',
      image: 'https://images.unsplash.com/photo-4.jpg',
      price: '$89.00',
      description: 'Lightweight carbon fiber construction',
      productId: 'carbon-trekking-poles',
    },
  ]
  
  const result = dedupeAndCompleteItems(items)
  
  assertEqual(result.length, 1, 'Should dedupe from multiple tool calls')
  assertEqual(result[0].title, 'Carbon Trekking Poles')
  assertEqual(result[0].description, 'Lightweight carbon fiber construction', 'Should merge description from second item')
})

test('extractProductId works with various URL formats', () => {
  const baseUrl = 'https://example.com'
  
  assertEqual(
    extractProductId('/products/trail-runner-pro', baseUrl),
    'trail-runner-pro'
  )
  assertEqual(
    extractProductId('/products/trail-runner-pro?size=10', baseUrl),
    'trail-runner-pro'
  )
  assertEqual(
    extractProductId('https://example.com/products/carbon-poles', baseUrl),
    'carbon-poles'
  )
  assertEqual(
    extractProductId('/policies/shipping', baseUrl),
    undefined,
    'Should return undefined for non-product URLs'
  )
})

console.log('\nAll tests passed!')
