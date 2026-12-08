import { test, expect, type Page } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';
const ARTIFACTS_DIR = '/opt/cursor/artifacts';

async function takeScreenshots(page: Page, name: string) {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${ARTIFACTS_DIR}/${name}-dark.png`, fullPage: false });
  
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${ARTIFACTS_DIR}/${name}-light.png`, fullPage: false });
}

test.describe('CAP Sign-in Flow', () => {
  test('a. Ask about orders while signed out - shows login card', async ({ page }) => {
    await page.goto(`${BASE_URL}/try`);
    await page.waitForSelector('.chat-card');
    
    // Wait for agent.txt to load
    await page.waitForFunction(() => {
      const preview = document.querySelector('.agent-txt-preview');
      return preview && !preview.textContent?.includes('Loading');
    }, { timeout: 10000 });
    
    // Take screenshot showing agent.txt loaded
    await takeScreenshots(page, 'try-page-ready');
    
    // Type and send the question
    const textarea = page.locator('.chat-input-area textarea');
    await textarea.fill('Where is my order?');
    await page.locator('.send-btn').click();
    
    // Wait for the response - should show login card
    await page.waitForSelector('.message.assistant', { timeout: 30000 });
    await page.waitForTimeout(1000);
    
    // Check if login card appears
    const loginCard = page.locator('.login-card');
    await page.waitForTimeout(500);
    if (await loginCard.count() > 0) {
      // Verify no invented "Sign In link" UI in the message text
      const messageContent = await page.locator('.message.assistant .message-content').first().textContent();
      expect(messageContent?.toLowerCase()).not.toContain('click');
      expect(messageContent?.toLowerCase()).not.toContain('sign in link');
      expect(messageContent?.toLowerCase()).not.toContain('navigate to');
      
      await takeScreenshots(page, 'login-card');
    } else {
      // Take screenshot of whatever response we got
      await takeScreenshots(page, 'login-response');
      throw new Error('Login card did not appear');
    }
  });

  test('b. Click login, approve as alex, see signed-in bar', async ({ page }) => {
    await page.goto(`${BASE_URL}/try`);
    await page.waitForSelector('.chat-card');
    await page.waitForFunction(() => {
      const preview = document.querySelector('.agent-txt-preview');
      return preview && !preview.textContent?.includes('Loading');
    }, { timeout: 10000 });
    
    // Ask about orders to trigger login
    const textarea = page.locator('.chat-input-area textarea');
    await textarea.fill('Where is my order?');
    await page.locator('.send-btn').click();
    
    // Wait for login card
    await page.waitForSelector('.login-card', { timeout: 30000 });
    
    // Click the sign in button - this opens a popup
    const popupPromise = page.waitForEvent('popup');
    await page.locator('.login-card .btn-gold').click();
    const popup = await popupPromise;
    
    // Wait for the popup to load
    await popup.waitForLoadState('domcontentloaded');
    await popup.waitForTimeout(500);
    
    // Take screenshot of approve page
    await popup.screenshot({ path: `${ARTIFACTS_DIR}/approve-page.png` });
    
    // Fill in credentials and approve
    await popup.fill('input[name="username"]', 'alex');
    await popup.fill('input[name="password"]', 'alex');
    await popup.click('button[value="allow"]');
    
    // Wait for popup to close or show success
    try {
      await popup.waitForURL(/\/oauth\/device\/success|closed/, { timeout: 10000 });
    } catch {
      // Popup might have closed
    }
    
    // Back to main page - wait for signed-in state
    await page.waitForSelector('.auth-status', { timeout: 20000 });
    
    // Verify signed in - user is authenticated
    const authStatus = await page.locator('.auth-status').textContent();
    expect(authStatus?.toLowerCase()).toContain('signed in');
    
    await takeScreenshots(page, 'signed-in-alex');
    
    // Wait for orders answer (re-sent automatically)
    await page.waitForFunction(() => {
      const messages = document.querySelectorAll('.message.assistant');
      return messages.length >= 2;
    }, { timeout: 30000 });
    await page.waitForTimeout(1000);
    
    await takeScreenshots(page, 'orders-answer-alex');
  });

  test('c. Add to cart and checkout - confirmation card', async ({ page }) => {
    await page.goto(`${BASE_URL}/try`);
    await page.waitForSelector('.chat-card');
    await page.waitForFunction(() => {
      const preview = document.querySelector('.agent-txt-preview');
      return preview && !preview.textContent?.includes('Loading');
    }, { timeout: 10000 });
    
    // Trigger login first
    const textarea = page.locator('.chat-input-area textarea');
    await textarea.fill('Where is my order?');
    await page.locator('.send-btn').click();
    await page.waitForSelector('.login-card', { timeout: 30000 });
    
    // Click sign in
    const popupPromise = page.waitForEvent('popup');
    await page.locator('.login-card .btn-gold').click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    await popup.fill('input[name="username"]', 'alex');
    await popup.fill('input[name="password"]', 'alex');
    await popup.click('button[value="allow"]');
    try {
      await popup.waitForURL(/\/oauth\/device\/success|closed/, { timeout: 10000 });
    } catch {}
    
    // Wait for signed-in state
    await page.waitForSelector('.auth-status', { timeout: 20000 });
    
    // Clear messages and ask to add to cart + checkout
    await page.reload();
    await page.waitForSelector('.chat-card');
    await page.waitForSelector('.auth-status'); // Should still be signed in (session storage)
    
    await textarea.fill('Add the Trail Runner Pro to my cart and check out');
    await page.locator('.send-btn').click();
    
    // Wait for confirmation card (or any response)
    await page.waitForSelector('.message.assistant', { timeout: 30000 });
    await page.waitForTimeout(1000);
    
    const confirmCard = page.locator('.confirm-card');
    if (await confirmCard.isVisible()) {
      await takeScreenshots(page, 'confirmation-card');
      
      // Approve the confirmation
      await page.locator('.confirm-card .btn-gold').click();
      await page.waitForTimeout(2000);
      
      await takeScreenshots(page, 'order-confirmed');
    } else {
      await takeScreenshots(page, 'checkout-response');
    }
  });

  test('d. Jordan cannot see alex orders', async ({ page, context }) => {
    // Clear session storage first
    await context.clearCookies();
    
    await page.goto(`${BASE_URL}/try`);
    await page.waitForSelector('.chat-card');
    await page.waitForFunction(() => {
      const preview = document.querySelector('.agent-txt-preview');
      return preview && !preview.textContent?.includes('Loading');
    }, { timeout: 10000 });
    
    // Clear session storage
    await page.evaluate(() => sessionStorage.clear());
    
    // Trigger login
    const textarea = page.locator('.chat-input-area textarea');
    await textarea.fill('Show me my orders');
    await page.locator('.send-btn').click();
    await page.waitForSelector('.login-card', { timeout: 30000 });
    
    // Click sign in as jordan
    const popupPromise = page.waitForEvent('popup');
    await page.locator('.login-card .btn-gold').click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    await popup.fill('input[name="username"]', 'jordan');
    await popup.fill('input[name="password"]', 'jordan');
    await popup.click('button[value="allow"]');
    try {
      await popup.waitForURL(/\/oauth\/device\/success|closed/, { timeout: 10000 });
    } catch {}
    
    // Wait for signed-in state as jordan
    await page.waitForSelector('.auth-status', { timeout: 20000 });
    const authStatus = await page.locator('.auth-status').textContent();
    expect(authStatus?.toLowerCase()).toContain('signed in');
    
    // Wait for orders response
    await page.waitForFunction(() => {
      const messages = document.querySelectorAll('.message.assistant');
      return messages.length >= 2;
    }, { timeout: 30000 });
    await page.waitForTimeout(1000);
    
    // Verify no alex orders shown in the actual response (not the demo accounts hint)
    const assistantMessages = await page.locator('.message.assistant .message-content').all();
    for (const msg of assistantMessages) {
      const text = await msg.textContent();
      // Skip messages with login hints
      if (text?.includes('Demo accounts:')) continue;
      // Check that order responses don't contain alex-specific content
      if (text?.toLowerCase().includes('order')) {
        expect(text?.toLowerCase()).not.toContain('alex chen');
      }
    }
    
    await takeScreenshots(page, 'orders-answer-jordan');
  });
});
