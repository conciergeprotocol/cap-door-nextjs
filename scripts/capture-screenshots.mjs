import { chromium } from 'playwright';
import fs from 'fs';

async function captureAll() {
  const browser = await chromium.launch();
  const outputDir = './screenshots';
  
  // Ensure directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      colorScheme
    });
    const page = await context.newPage();
    
    // Home page
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${outputDir}/home-${colorScheme}.png` });
    console.log(`Captured: home-${colorScheme}.png`);
    
    // Products catalog
    await page.goto('http://localhost:3000/products', { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${outputDir}/products-${colorScheme}.png` });
    console.log(`Captured: products-${colorScheme}.png`);
    
    // Try page - Ask tab
    await page.goto('http://localhost:3000/try', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${outputDir}/try-ask-${colorScheme}.png` });
    console.log(`Captured: try-ask-${colorScheme}.png`);
    
    // Try page - Compare tab (empty state)
    await page.click('button:has-text("Compare")');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${outputDir}/try-compare-empty-${colorScheme}.png` });
    console.log(`Captured: try-compare-empty-${colorScheme}.png`);
    
    // OAuth sign-in page
    await page.goto('http://localhost:3000/oauth', { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${outputDir}/oauth-signin-${colorScheme}.png` });
    console.log(`Captured: oauth-signin-${colorScheme}.png`);
    
    // Sample product pages
    for (const pid of ['trail-runner-pro', 'day-pack-25', 'headlamp-pro']) {
      await page.goto(`http://localhost:3000/products/${pid}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${outputDir}/product-${pid}-${colorScheme}.png` });
      console.log(`Captured: product-${pid}-${colorScheme}.png`);
    }
    
    await context.close();
  }
  
  await browser.close();
  console.log('All screenshots captured!');
}

captureAll().catch(console.error);
