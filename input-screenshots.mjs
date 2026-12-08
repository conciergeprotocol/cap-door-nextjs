import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const OUTPUT_DIR = '/opt/cursor/artifacts';

// Mock response with deduped products
const mockResponse = {
  id: 'msg_mock_123',
  status: 'done',
  reply: `Here's the **Merino Base Layer** you asked about:

The Merino Base Layer is perfect for cold weather activities:

- 100% merino wool construction
- Moisture-wicking and temperature regulating
- Available in multiple sizes

It's priced at **$79.00** and we have good stock in all sizes.`,
  items: [
    {
      type: 'product',
      title: 'Merino Base Layer',
      url: '/products/merino-base-layer?size=M',
      image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&q=80&auto=format&fit=crop',
      price: '$79.00',
      size: 'M',
      stock: 'In Stock'
    }
  ],
  as_of: new Date().toISOString(),
  created_at: new Date().toISOString(),
  finished_at: new Date().toISOString()
};

async function takeScreenshot(page, name, description) {
  const path = `${OUTPUT_DIR}/${name}.png`;
  await page.screenshot({ path, fullPage: false });
  console.log(`  ✓ ${description}: ${name}.png`);
}

async function main() {
  console.log('=== Taking input and state screenshots ===\n');
  
  const browser = await chromium.launch({ headless: true });
  
  // 1. Idle input (empty state)
  console.log('1. Idle input screenshots...');
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.fonts.ready);
    await page.waitForTimeout(1000);
    
    await takeScreenshot(page, `input-idle-${scheme}`, `Idle input ${scheme}`);
    await context.close();
  }
  
  // 2. Focused input with text typed
  console.log('\n2. Focused input with text...');
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.fonts.ready);
    await page.waitForTimeout(500);
    
    // Focus and type
    const textarea = await page.locator('textarea').first();
    await textarea.click();
    await textarea.fill('Tell me about the Merino Base Layer');
    await page.waitForTimeout(500);
    
    await takeScreenshot(page, `input-focused-${scheme}`, `Focused input with text ${scheme}`);
    await context.close();
  }
  
  // 3. Running state with dark Stop button
  console.log('\n3. Running state with Stop button...');
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    
    // Delay the response to capture loading state
    await page.route('**/cap/v1/messages', async (route) => {
      await new Promise(r => setTimeout(r, 60000)); // Will timeout, we just want loading state
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockResponse)
      });
    });
    
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.fonts.ready);
    await page.waitForTimeout(500);
    
    const textarea = await page.locator('textarea').first();
    await textarea.fill('Tell me about products');
    await page.waitForTimeout(200);
    
    const submitBtn = await page.locator('.send-btn').first();
    await submitBtn.click();
    
    // Wait for loading state
    await page.waitForSelector('.typing-indicator', { timeout: 5000 });
    await page.waitForTimeout(500);
    
    await takeScreenshot(page, `input-running-${scheme}`, `Running state with Stop ${scheme}`);
    await context.close();
  }
  
  // 4. Chat with deduped cards (single product)
  console.log('\n4. Chat with deduped cards...');
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    
    await page.route('**/cap/v1/messages', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockResponse)
      });
    });
    
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.fonts.ready);
    await page.waitForTimeout(500);
    
    const textarea = await page.locator('textarea').first();
    await textarea.fill('Tell me about the Merino Base Layer');
    await page.waitForTimeout(200);
    
    const submitBtn = await page.locator('.send-btn').first();
    await submitBtn.click();
    
    await page.waitForSelector('.message.assistant', { timeout: 10000 });
    await page.waitForSelector('.cap-cards-list', { timeout: 5000 });
    await page.waitForTimeout(2000);
    
    // Scroll to show cards
    await page.evaluate(() => {
      const chatMessages = document.querySelector('.chat-messages');
      if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
    });
    await page.waitForTimeout(500);
    
    await takeScreenshot(page, `chat-deduped-${scheme}`, `Chat with deduped cards ${scheme}`);
    await context.close();
  }
  
  // 5. Mobile versions
  console.log('\n5. Mobile screenshots...');
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      colorScheme: scheme,
    });
    const page = await context.newPage();
    
    await page.route('**/cap/v1/messages', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockResponse)
      });
    });
    
    await page.goto(`${BASE_URL}/try`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.fonts.ready);
    await page.waitForTimeout(500);
    
    const textarea = await page.locator('textarea').first();
    await textarea.fill('Tell me about the Merino Base Layer');
    await page.waitForTimeout(200);
    
    const submitBtn = await page.locator('.send-btn').first();
    await submitBtn.click();
    
    await page.waitForSelector('.message.assistant', { timeout: 10000 });
    await page.waitForSelector('.cap-cards-list', { timeout: 5000 });
    await page.waitForTimeout(2000);
    
    await page.evaluate(() => {
      const chatMessages = document.querySelector('.chat-messages');
      if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;
    });
    await page.waitForTimeout(500);
    
    await takeScreenshot(page, `chat-mobile-${scheme}`, `Chat mobile ${scheme}`);
    await context.close();
  }
  
  await browser.close();
  console.log('\nDone!');
}

main().catch(console.error);
