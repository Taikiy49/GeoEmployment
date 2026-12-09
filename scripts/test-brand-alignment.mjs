import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { selectApplicationTask } from './application-navigation-test-helpers.mjs';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:4174';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Only test a local preview.');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const bounds = locator => locator.evaluate(node => {
  const rect = node.getBoundingClientRect();
  return { left: rect.left, width: rect.width, right: rect.right };
});
const sameEdges = (a, b) => Math.abs(a.left - b.left) <= 1 && Math.abs(a.right - b.right) <= 1;
await mkdir('tmp/brand-review', { recursive: true });
try {
  for (const width of [375, 768, 1440, 1920, 2560]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request();
      if (new URL(request.url()).origin !== base || !['GET', 'HEAD'].includes(request.method())) return route.abort();
      return route.continue();
    });
    await page.goto(base);
    await page.evaluate(async () => {
      await Promise.all([document.fonts.load('600 20px Montserrat'), document.fonts.load('400 16px "DM Sans"')]);
      await document.fonts.ready;
    });
    const styles = await page.evaluate(() => ({
      body: getComputedStyle(document.body).fontFamily,
      heading: getComputedStyle(document.querySelector('h1')).fontFamily,
      header: getComputedStyle(document.querySelector('header')).backgroundColor,
      accent: getComputedStyle(document.querySelector('.brand-logo')).backgroundColor,
      fonts: document.fonts.check('600 20px Montserrat') && document.fonts.check('400 16px "DM Sans"'),
    }));
    assert.match(styles.body, /DM Sans/);
    assert.match(styles.heading, /Montserrat/);
    assert.equal(styles.header, 'rgb(45, 49, 66)');
    assert.equal(styles.accent, 'rgb(244, 205, 0)');
    assert.ok(styles.fonts, 'Self-hosted fonts loaded.');
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && !video.autoplay && video.paused;
    });
    const openings = await bounds(page.locator('#open-roles > .brand-container'));
    const hero = await bounds(page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::div[contains(@class,"brand-container")]'));
    const publicFooter = await bounds(page.locator('footer > .brand-container'));
    assert.ok(sameEdges(hero, openings) && sameEdges(openings, publicFooter), 'Public content and footer use the same outer gutters.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await page.screenshot({ path: `tmp/brand-review/careers-${width}.png`, fullPage: true });
    await page.goto(base + '/apply');
    await page.getByRole('button', { name: 'Begin General Application', exact: true }).click();
    await selectApplicationTask(page, 'Personal information');
    const first = page.getByLabel('First Name', { exact: false });
    await first.fill('Brand TEST');
    assert.equal(await first.evaluate(node => getComputedStyle(node).fontSize), '16px');
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.activeElement?.matches('input, button, textarea')));
    // Framer entrances are JavaScript-driven; CSS reduced-motion does not
    // settle their opacity. Capture the completed state, not a mid-fade frame.
    await page.waitForFunction(() => {
      const nav = document.querySelector('nav[aria-label="Application progress"]');
      return nav && Number(getComputedStyle(nav.parentElement).opacity) === 1;
    });
    const shell = await bounds(page.locator('#main-content > div > .bg-white'));
    const root = await bounds(page.locator('#root'));
    assert.ok(sameEdges(shell, openings), 'Application shell uses the same width as the job board, without a nested cap.');
    const targetGutter = width >= 1920 ? (width >= 2560 ? 224 : 120) : Math.max(12, Math.min(width * 0.02, 28));
    assert.ok(shell.left >= 11 && shell.left <= targetGutter + 1, `Expected tighter side gutters at ${width}px; got ${shell.left}px.`);
    const rightGutter = root.right - shell.right;
    assert.ok(rightGutter >= 11 && Math.abs(shell.left - root.left - rightGutter) <= 1, 'Content is centered inside the layout, excluding the reserved scrollbar.');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.screenshot({ path: `tmp/brand-review/application-${width}.png`, fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await selectApplicationTask(page, 'Position');
    const select = page.getByRole('combobox').first();
    await select.click();
    await page.getByRole('listbox').waitFor();
    await page.screenshot({ path: `tmp/brand-review/select-${width}.png` });
    await page.keyboard.press('Escape');
    await page.evaluate(() => localStorage.setItem('geolabs_current_user', JSON.stringify({ id: 'brand-test', email: 'brand@example.com', full_name: 'Brand TEST', role: 'admin' })));
    await page.goto(base + '/admin');
    await page.getByRole('heading', { name: 'Hiring Overview' }).waitFor();
    await page.getByText('Active Applications', { exact: true }).waitFor();
    const admin = page.getByRole('main');
    const dashboard = await bounds(admin.locator(':scope > div'));
    const workspace = await bounds(admin.locator('..'));
    const adminGutter = width >= 1024 ? 16 : 12;
    const adminSidebar = page.getByRole('complementary');
    if (width >= 1024) assert.ok(Math.abs(workspace.left - (await bounds(adminSidebar)).right) <= 1, 'The HR workspace starts just after the sidebar.');
    assert.ok(Math.abs(dashboard.left - workspace.left - adminGutter) <= 1, 'The overview uses a small left gutter.');
    assert.ok(Math.abs(workspace.right - dashboard.right - adminGutter) <= 1, 'The overview fills the available width with a matching right gutter.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `tmp/brand-review/admin-${width}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: ${Math.round(shell.left)}px centered applicant gutter; ${adminGutter}px HR gutters, matched public edges, brand, keyboard, and reduced motion.`);
    await page.close();
  }
} finally {
  await browser.close();
}
