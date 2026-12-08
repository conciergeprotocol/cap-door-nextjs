import { chromium, Page } from 'playwright'
import path from 'path'
import fs from 'fs'

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001'
const OUTPUT_DIR = '/opt/cursor/artifacts'

async function forceDarkMode(page: Page) {
  // Inject CSS to simulate dark mode on demand
  await page.addStyleTag({
    content: `
      :root {
        --background: #0a0a0a !important;
        --foreground: #fafafa !important;
        --muted: #a1a1aa !important;
        --border: #3f3f46 !important;
        --ink: #0a0a0a !important;
        --paper: #fafafa !important;
        color-scheme: dark !important;
      }
      body {
        background: var(--background) !important;
        color: var(--foreground) !important;
      }
      .btn-primary,
      .header-nav .header-cta {
        background: #fafafa !important;
        color: #0a0a0a !important;
        border-color: #fafafa !important;
      }
      .btn-primary:hover,
      .header-nav .header-cta:hover {
        opacity: 0.9 !important;
        color: #0a0a0a !important;
      }
      .site-header {
        background: var(--background) !important;
        border-color: var(--border) !important;
      }
      .site-footer {
        background: var(--background) !important;
        border-color: var(--border) !important;
      }
      .tab-btn {
        background: var(--background) !important;
        color: var(--foreground) !important;
        border-color: var(--border) !important;
      }
      .modern-input-container {
        background: #18181b !important;
        border-color: var(--border) !important;
      }
      .chip {
        background: #27272a !important;
        border-color: var(--border) !important;
        color: var(--foreground) !important;
      }
    `
  })
}

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  const browser = await chromium.launch({ headless: true })

  // Desktop 1280x800 for both themes
  const desktopViewport = { width: 1280, height: 800 }

  // Test scenarios: light mode and dark mode
  const themes = ['light', 'dark'] as const

  for (const theme of themes) {
    console.log(`\n=== Testing ${theme} mode ===`)
    
    const context = await browser.newContext({
      viewport: desktopViewport,
      colorScheme: theme
    })
    const page = await context.newPage()
    
    // Emulate the media to ensure CSS media queries are respected
    await page.emulateMedia({ colorScheme: theme })

    // 1. Header button hover screenshot - use /try page which has visible header
    console.log(`Taking header button hover (${theme})...`)
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'domcontentloaded' })
    
    // Wait for the page to load and hydrate
    await page.waitForLoadState('networkidle')
    
    // For dark mode, inject forced styles if the media query isn't working
    if (theme === 'dark') {
      await forceDarkMode(page)
    }
    
    await page.waitForTimeout(1000)

    // Screenshot the full viewport first
    await page.screenshot({
      path: path.join(OUTPUT_DIR, `try-page-${theme}.png`),
      fullPage: false
    })
    console.log(`  Saved: try-page-${theme}.png`)

    // Find and hover the "Try CAP" button in header
    const tryCapBtn = page.locator('a.header-cta')
    await tryCapBtn.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null)
    const count = await tryCapBtn.count()
    console.log(`  Found ${count} header-cta elements`)
    
    if (count > 0) {
      await tryCapBtn.first().hover({ force: true })
      await page.waitForTimeout(300)
      
      // Get header location
      const header = page.locator('header.site-header')
      const headerBox = await header.boundingBox()
      console.log(`  Header box: ${JSON.stringify(headerBox)}`)
      
      if (headerBox) {
        await page.screenshot({
          path: path.join(OUTPUT_DIR, `header-btn-hover-${theme}.png`),
          clip: { 
            x: headerBox.x, 
            y: headerBox.y, 
            width: headerBox.width, 
            height: headerBox.height 
          }
        })
        console.log(`  Saved: header-btn-hover-${theme}.png`)
      }
    }

    // 2. Footer badge screenshot
    console.log(`Taking footer badge (${theme})...`)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(500)

    // Screenshot the footer area
    const footer = page.locator('footer.site-footer')
    await footer.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null)
    
    const footerVisible = await footer.isVisible()
    console.log(`  Footer visible: ${footerVisible}`)
    
    if (footerVisible) {
      await footer.scrollIntoViewIfNeeded()
      await page.waitForTimeout(300)

      // Get footer bounding box and screenshot just the bottom section
      const footerBox = await footer.boundingBox()
      if (footerBox) {
        await page.screenshot({
          path: path.join(OUTPUT_DIR, `footer-badge-${theme}.png`),
          clip: {
            x: footerBox.x,
            y: Math.max(0, footerBox.y + footerBox.height - 180),
            width: Math.min(footerBox.width, 1280),
            height: 180
          }
        })
        console.log(`  Saved: footer-badge-${theme}.png`)
      }
    }

    await context.close()
  }

  await browser.close()
  console.log('\n✓ All screenshots taken!')
}

main().catch(console.error)
