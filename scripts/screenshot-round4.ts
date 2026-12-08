import { chromium, Page } from 'playwright'
import path from 'path'
import fs from 'fs'

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001'
const OUTPUT_DIR = '/opt/cursor/artifacts'

async function forceDarkMode(page: Page) {
  await page.addStyleTag({
    content: `
      :root {
        --background: #0a0a0a !important;
        --foreground: #fafafa !important;
        --muted: #a1a1aa !important;
        --border: #3f3f46 !important;
        --ink: #0a0a0a !important;
        --paper: #fafafa !important;
        --gray-100: #f4f4f5 !important;
        --gray-200: #e4e4e7 !important;
        --gray-400: #a1a1aa !important;
        --gray-500: #71717a !important;
        --gray-700: #3f3f46 !important;
        --gray-800: #27272a !important;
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
      .site-header, .site-footer {
        background: var(--background) !important;
        border-color: var(--border) !important;
      }
      .card, .chat-card {
        background: var(--gray-800) !important;
        border-color: var(--border) !important;
      }
      .message.assistant .message-bubble {
        background: var(--gray-700) !important;
      }
      .tab-btn {
        background: var(--background) !important;
        color: var(--foreground) !important;
        border-color: var(--border) !important;
      }
      .modern-input-container {
        background: var(--gray-800) !important;
        border-color: var(--border) !important;
      }
      .chip {
        background: var(--gray-700) !important;
        border-color: var(--border) !important;
        color: var(--foreground) !important;
      }
      .markdown-content .markdown-code-inline {
        background: var(--gray-700) !important;
      }
    `
  })
}

// Mock assistant message HTML with markdown list
const mockAssistantMessage = `
<div class="message assistant">
  <div class="message-bubble">
    <div class="message-content">
      <div class="markdown-content">
        <p class="markdown-p">Here are some <strong class="markdown-strong">trail running shoes</strong> we have:</p>
        <ul class="markdown-list">
          <li>Trail Runner Pro - $139.00</li>
          <li>Summit Hiker - $189.00</li>
          <li>Everyday Trainer - $99.00</li>
        </ul>
        <p class="markdown-p">All of these are great for outdoor adventures. The Trail Runner Pro is our most popular choice.</p>
      </div>
    </div>
  </div>
</div>
`

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  const browser = await chromium.launch({ headless: true })
  const desktopViewport = { width: 1280, height: 900 }

  const themes = ['light', 'dark'] as const

  for (const theme of themes) {
    console.log(`\n=== Testing ${theme} mode ===`)
    
    const context = await browser.newContext({
      viewport: desktopViewport,
      colorScheme: theme
    })
    const page = await context.newPage()
    await page.emulateMedia({ colorScheme: theme })

    // Go to try page
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'networkidle' })
    if (theme === 'dark') await forceDarkMode(page)
    await page.waitForTimeout(500)

    // 1. Screenshot input IDLE state (before clicking)
    console.log(`Taking input idle (${theme})...`)
    await page.screenshot({
      path: path.join(OUTPUT_DIR, `input-idle-${theme}.png`),
      fullPage: false
    })
    console.log(`  Saved: input-idle-${theme}.png`)

    // Measure input border color when idle
    const idleBorder = await page.evaluate(() => {
      const container = document.querySelector('.modern-input-container') as HTMLElement
      if (container) {
        return window.getComputedStyle(container).borderColor
      }
      return null
    })
    console.log(`  Idle border color: ${idleBorder}`)

    // 2. Focus the input and screenshot FOCUSED state
    console.log(`Taking input focused (${theme})...`)
    const textarea = page.locator('.modern-input-container textarea')
    await textarea.click()
    await page.waitForTimeout(300)
    
    // Measure focused border color
    const focusedBorder = await page.evaluate(() => {
      const container = document.querySelector('.modern-input-container') as HTMLElement
      if (container) {
        return window.getComputedStyle(container).borderColor
      }
      return null
    })
    console.log(`  Focused border color: ${focusedBorder}`)
    
    await page.screenshot({
      path: path.join(OUTPUT_DIR, `input-focused-${theme}.png`),
      fullPage: false
    })
    console.log(`  Saved: input-focused-${theme}.png`)

    // 3. Inject mock assistant message with markdown list to test spacing
    console.log(`Injecting mock message (${theme})...`)
    await page.evaluate((html) => {
      const messagesContainer = document.querySelector('.chat-messages')
      if (messagesContainer) {
        // Clear existing content
        const empty = messagesContainer.querySelector('.chat-empty')
        if (empty) empty.remove()
        // Add mock message
        messagesContainer.innerHTML = html
      }
    }, mockAssistantMessage)
    await page.waitForTimeout(300)

    // Screenshot the chat with mock message
    await page.screenshot({
      path: path.join(OUTPUT_DIR, `chat-deduped-${theme}.png`),
      fullPage: false
    })
    console.log(`  Saved: chat-deduped-${theme}.png`)

    // 4. Measure list item gaps
    console.log(`Measuring list item gaps (${theme})...`)
    const measurements = await page.evaluate(() => {
      const results: string[] = []
      const listItems = document.querySelectorAll('.markdown-content li')
      
      if (listItems.length > 1) {
        for (let i = 0; i < listItems.length - 1; i++) {
          const rect1 = listItems[i].getBoundingClientRect()
          const rect2 = listItems[i + 1].getBoundingClientRect()
          const gap = rect2.top - rect1.bottom
          results.push(`li[${i}] to li[${i+1}]: ${gap.toFixed(1)}px`)
        }
      } else {
        results.push('No list items found or only 1 item')
      }
      
      // Also check ul/ol margins
      const lists = document.querySelectorAll('.markdown-content ul, .markdown-content ol')
      lists.forEach((list, i) => {
        const style = window.getComputedStyle(list)
        results.push(`list[${i}] margin: ${style.marginTop} ${style.marginBottom}, padding-left: ${style.paddingLeft}`)
      })
      
      // Check p margins
      const paras = document.querySelectorAll('.markdown-content p, .markdown-content .markdown-p')
      paras.forEach((p, i) => {
        const style = window.getComputedStyle(p)
        if (i < 3) results.push(`p[${i}] margin: ${style.marginTop} ${style.marginBottom}`)
      })
      
      // Check li margins
      listItems.forEach((li, i) => {
        const style = window.getComputedStyle(li)
        if (i < 3) results.push(`li[${i}] margin: ${style.marginTop} ${style.marginBottom}`)
      })
      
      return results
    })
    
    console.log('  Measurements:')
    measurements.forEach(m => console.log(`    ${m}`))

    // 5. Check assistant bubble width
    const bubbleWidth = await page.evaluate(() => {
      const bubble = document.querySelector('.message.assistant .message-bubble') as HTMLElement
      const messagesArea = document.querySelector('.chat-messages') as HTMLElement
      if (bubble && messagesArea) {
        const bubbleRect = bubble.getBoundingClientRect()
        const areaRect = messagesArea.getBoundingClientRect()
        return {
          bubbleWidth: bubbleRect.width.toFixed(0) + 'px',
          messagesAreaWidth: areaRect.width.toFixed(0) + 'px',
          ratio: ((bubbleRect.width / areaRect.width) * 100).toFixed(1) + '%'
        }
      }
      return null
    })
    console.log(`  Assistant bubble width: ${JSON.stringify(bubbleWidth)}`)

    await context.close()
  }

  await browser.close()
  console.log('\n✓ All screenshots taken!')
}

main().catch(console.error)
