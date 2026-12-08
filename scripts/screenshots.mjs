import { chromium } from 'playwright'
import { mkdirSync, existsSync } from 'fs'
import { join } from 'path'

const screenshotsDir = join(process.cwd(), 'screenshots')
if (!existsSync(screenshotsDir)) {
  mkdirSync(screenshotsDir, { recursive: true })
}

async function takeScreenshots() {
  const browser = await chromium.launch({ headless: true })
  
  const pages = [
    { name: 'home', url: 'http://localhost:3000/', waitFor: 2000 },
    { name: 'products', url: 'http://localhost:3000/products', waitFor: 2000 },
    { name: 'product-detail', url: 'http://localhost:3000/products/trail-runner-pro', waitFor: 2000 },
    { name: 'try-chat', url: 'http://localhost:3000/try', waitFor: 1000 },
    { name: 'policies', url: 'http://localhost:3000/policies/shipping', waitFor: 1000 },
    { name: 'dashboard', url: 'http://localhost:3000/dashboard', waitFor: 1000 },
  ]

  for (const mode of ['light', 'dark']) {
    console.log(`\n=== Taking ${mode} mode screenshots ===`)
    
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: mode,
    })

    for (const page of pages) {
      const p = await context.newPage()
      console.log(`  ${page.name}...`)
      
      try {
        await p.goto(page.url, { waitUntil: 'load', timeout: 15000 })
        await p.waitForTimeout(page.waitFor)
        await p.screenshot({
          path: join(screenshotsDir, `${page.name}-${mode}.png`),
          fullPage: false,
        })
      } catch (err) {
        console.error(`    Error: ${err.message}`)
      }
      
      await p.close()
    }
    
    await context.close()
  }
  
  await browser.close()
  console.log('\nDone! Screenshots saved to ./screenshots/')
}

takeScreenshots().catch(console.error)
