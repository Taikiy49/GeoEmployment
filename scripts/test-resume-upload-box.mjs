import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.route('**/api/**', route => route.request().method() === 'GET' ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(`${process.env.TEST_BASE_URL || 'http://127.0.0.1:4178'}/apply`);
    await page.getByRole('button', { name: /begin general application/i }).click();
    await page.getByRole('button', { name: '1 Resume', exact: true }).click();
    const choose = page.getByRole('button', { name: 'Choose resume file', exact: true });
    await choose.waitFor();
    for (const position of [{ x: 8, y: 8 }, { x: 20, y: 100 }]) {
      const pending = page.waitForEvent('filechooser');
      await choose.click({ position });
      await pending;
    }
    const pending = page.waitForEvent('filechooser');
    await choose.focus();
    await choose.press('Enter');
    await (await pending).setFiles({ name: 'upload-test.txt', mimeType: 'text/plain', buffer: Buffer.from('Synthetic resume for upload control testing.') });
    await page.getByText('Resume attached and ready to send with your application.', { exact: true }).waitFor();
    let unexpectedChooser = false;
    page.on('filechooser', () => { unexpectedChooser = true; });
    await page.getByRole('button', { name: 'Remove resume', exact: true }).click();
    await choose.waitFor();
    assert.equal(unexpectedChooser, false, 'Removing a resume must not reopen the file picker.');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await page.screenshot({ path: `tmp/upload-box-${width}.png` });
    await context.close();
  }
  console.log('Desktop/mobile upload-box corners, keyboard selection, attachment, and independent removal passed. No mail sent.');
} finally {
  await browser.close();
}
