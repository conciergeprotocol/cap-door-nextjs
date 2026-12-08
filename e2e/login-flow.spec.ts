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
    
    // Measure gap between paragraph and list in the orders answer
    const gaps = await page.evaluate(() => {
      const content = document.querySelector('.message.assistant:last-child .markdown-content');
      if (!content) return { pToUl: -1, liToLi: -1 };
      
      const p = content.querySelector('.markdown-p');
      const ul = content.querySelector('.markdown-list');
      const lis = content.querySelectorAll('.markdown-list li');
      
      let pToUl = -1;
      let liToLi = -1;
      
      if (p && ul) {
        const pRect = p.getBoundingClientRect();
        const ulRect = ul.getBoundingClientRect();
        pToUl = Math.round(ulRect.top - pRect.bottom);
      }
      
      if (lis.length >= 2) {
        const li1Rect = lis[0].getBoundingClientRect();
        const li2Rect = lis[1].getBoundingClientRect();
        liToLi = Math.round(li2Rect.top - li1Rect.bottom);
      }
      
      return { pToUl, liToLi };
    });
    
    console.log(`Measured gaps - p to ul: ${gaps.pToUl}px, li to li: ${gaps.liToLi}px`);
    
    // Gap between paragraph and list should be 8px or less
    expect(gaps.pToUl).toBeLessThanOrEqual(8);
    expect(gaps.pToUl).toBeGreaterThanOrEqual(0);
  });

  test('c. Add to cart and checkout - confirmation card', async ({ page }) => {
    await page.goto(`${BASE_URL}/try`);
    await page.waitForSelector('.chat-card');
    await page.waitForFunction(() => {
      const preview = document.querySelector('.agent-txt-preview');
      return preview && !preview.textContent?.includes('Loading');
    }, { timeout: 10000 });
    
    // First, trigger login with read scope
    const textarea = page.locator('.chat-input-area textarea');
    await textarea.fill('Where is my order?');
    await page.locator('.send-btn').click();
    await page.waitForSelector('.login-card', { timeout: 30000 });
    
    // Click sign in - with write scope, click "Allow changes" button
    const popupPromise = page.waitForEvent('popup');
    await page.locator('.login-card .btn-gold').click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    await popup.fill('input[name="username"]', 'alex');
    await popup.fill('input[name="password"]', 'alex');
    // Click "Allow changes" to grant write scope (not "Allow read only")
    await popup.click('button[value="allow_write"]');
    try {
      await popup.waitForURL(/\/oauth\/device\/success|closed/, { timeout: 10000 });
    } catch {}
    
    // Wait for signed-in state
    await page.waitForSelector('.auth-status', { timeout: 20000 });
    
    // Now ask to add to cart + checkout - should get confirmation card
    await page.reload();
    await page.waitForSelector('.chat-card');
    await page.waitForSelector('.auth-status'); // Should still be signed in
    
    const textareaReloaded = page.locator('.chat-input-area textarea');
    await textareaReloaded.fill('Add the Trail Runner Pro to my cart and check out');
    await page.locator('.send-btn').click();
    
    // Wait for confirmation card to appear
    await page.waitForSelector('.confirm-card', { timeout: 30000 });
    await page.waitForTimeout(500);
    
    // Take screenshot of confirmation card
    await takeScreenshots(page, 'confirmation-card');
    
    // Verify confirmation card has the expected content
    const confirmCard = page.locator('.confirm-card');
    expect(await confirmCard.count()).toBeGreaterThan(0);
    const confirmText = await confirmCard.textContent();
    expect(confirmText?.toLowerCase()).toContain('confirmation');
    
    // Click Approve - this opens the OAuth confirmation page in a popup
    const confirmPopupPromise = page.waitForEvent('popup', { timeout: 10000 });
    await page.locator('.confirm-card .btn-gold').click();
    const confirmPopup = await confirmPopupPromise;
    
    // Wait for the confirmation page to load
    await confirmPopup.waitForLoadState('domcontentloaded');
    await confirmPopup.waitForTimeout(1000);
    
    // Take screenshot of confirmation page
    await confirmPopup.screenshot({ path: `${ARTIFACTS_DIR}/confirm-page.png` });
    
    // The confirmation page may require login first (shows "Log in and approve")
    // Check if there's a username field
    const usernameField = confirmPopup.locator('input[name="username"]');
    if (await usernameField.isVisible({ timeout: 2000 }).catch(() => false)) {
      // Need to log in first
      await confirmPopup.fill('input[name="username"]', 'alex');
      await confirmPopup.fill('input[name="password"]', 'alex');
    }
    
    // Click the approve button
    const approveBtn = confirmPopup.locator('button[value="approve"]');
    if (await approveBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await approveBtn.click();
      // The popup will close after approval - wait a bit for it
      try {
        await confirmPopup.waitForEvent('close', { timeout: 5000 });
      } catch {
        // Try to close manually if still open
        try {
          await confirmPopup.close();
        } catch {
          // Already closed
        }
      }
    } else {
      // No approve button found - try to close
      try {
        await confirmPopup.close();
      } catch {
        // Already closed
      }
    }
    
    // Wait for the done state - either confirm-card.done appears or error message
    await page.waitForTimeout(5000);
    
    // Take screenshot of final state
    await takeScreenshots(page, 'confirmation-done');
    
    // Check for success - either confirmDone card or success message
    const doneCard = page.locator('.confirm-card.done');
    const errorText = await page.locator('.message.assistant').last().textContent();
    
    // Assert no error messages - fail if we see "failed" in the response
    if (errorText?.toLowerCase().includes('failed') || errorText?.toLowerCase().includes('error')) {
      // Take a screenshot of the error state for debugging
      await takeScreenshots(page, 'confirmation-error');
      expect(errorText).not.toContain('failed');
      expect(errorText).not.toContain('Unexpected token');
    }
    
    // Should have either a done card or a success message
    const hasDoneCard = await doneCard.isVisible().catch(() => false);
    const hasSuccessMessage = errorText?.toLowerCase().includes('order') && 
                              errorText?.toLowerCase().includes('placed');
    expect(hasDoneCard || hasSuccessMessage).toBe(true);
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

  test('e. Returns policy has sensible paragraph spacing', async ({ page }) => {
    await page.goto(`${BASE_URL}/try`);
    await page.waitForSelector('.chat-card');
    await page.waitForFunction(() => {
      const preview = document.querySelector('.agent-txt-preview');
      return preview && !preview.textContent?.includes('Loading');
    }, { timeout: 10000 });
    
    // Ask about returns policy - should return multi-paragraph answer
    const textarea = page.locator('.chat-input-area textarea');
    await textarea.fill('What is your return policy?');
    await page.locator('.send-btn').click();
    
    // Wait for response
    await page.waitForSelector('.message.assistant', { timeout: 30000 });
    await page.waitForTimeout(1500);
    
    await takeScreenshots(page, 'returns-policy');
    
    // Measure paragraph spacing
    const gaps = await page.evaluate(() => {
      const content = document.querySelector('.message.assistant .markdown-content');
      if (!content) return { p1ToP2: -1 };
      
      const paragraphs = content.querySelectorAll('.markdown-p');
      let p1ToP2 = -1;
      
      if (paragraphs.length >= 2) {
        const p1Rect = paragraphs[0].getBoundingClientRect();
        const p2Rect = paragraphs[1].getBoundingClientRect();
        p1ToP2 = Math.round(p2Rect.top - p1Rect.bottom);
      }
      
      return { p1ToP2 };
    });
    
    console.log(`Returns policy paragraph gap: ${gaps.p1ToP2}px`);
    
    // Paragraph spacing should be sensible (between 4-12px)
    if (gaps.p1ToP2 >= 0) {
      expect(gaps.p1ToP2).toBeGreaterThanOrEqual(4);
      expect(gaps.p1ToP2).toBeLessThanOrEqual(12);
    }
  });
});
