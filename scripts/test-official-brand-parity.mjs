import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright-core';

// CI uses the pinned GeoWeb design contract. Set GEOWEB_REFERENCE_URL to a
// local GeoWeb preview or https://test.geolabs.net to compare both rendered
// sites at identical CSS viewport sizes. No application or form writes.
const portal = new URL(process.env.TEST_BASE_URL || 'http://127.0.0.1:4174');
const reference = process.env.GEOWEB_REFERENCE_URL ? new URL(process.env.GEOWEB_REFERENCE_URL) : null;
const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];
assert.ok(loopbackHosts.includes(portal.hostname), 'Only test a local portal preview.');
if (reference) assert.ok(loopbackHosts.includes(reference.hostname) || reference.origin === 'https://test.geolabs.net', 'Only test a local GeoWeb preview or the Geolabs staging origin.');
for (const target of [portal, reference].filter(Boolean)) {
  assert.ok(['http:', 'https:'].includes(target.protocol));
  assert.equal(target.username + target.password, '', 'Test URLs must not include credentials.');
}

const ink = 'rgb(45, 49, 66)';
const yellow = 'rgb(244, 205, 0)';
const navText = 'rgb(224, 228, 236)';
const display = 'Montserrat, sans-serif';
const body = '"DM Sans", sans-serif';
const anniversaryHash = '7aaf83c66d6d551cdd05a85a02623d06b272c2e277cee6bb8baa7277313df0b1';
const dimensions = ['fontSize', 'lineHeight', 'letterSpacing', 'minHeight', 'paddingTop', 'paddingRight', 'columnGap', 'borderTopLeftRadius'];
const textProperties = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'];
const buttonProperties = [...textProperties, 'backgroundColor', 'color', 'minHeight', 'paddingTop', 'paddingRight', 'columnGap', 'borderTopLeftRadius'];

const near = (actual, expected, label) => {
  assert.ok(Math.abs(Number.parseFloat(actual) - Number.parseFloat(expected)) <= 0.2, `${label}: expected ${expected}, got ${actual}.`);
};

function checkStyle(actual, expected, label) {
  for (const [key, value] of Object.entries(expected)) {
    if (dimensions.includes(key) && Number.isFinite(Number.parseFloat(value))) near(actual[key], value, `${label} ${key}`);
    else assert.equal(actual[key], value, `${label} ${key}`);
  }
}

function pick(object, keys) {
  return Object.fromEntries(keys.map(key => [key, object[key]]));
}

async function computed(locator, properties) {
  return locator.evaluate((element, properties) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(properties.map(key => [key, style[key]]));
  }, properties);
}

async function measure(page, isReference, verifyHash) {
  const logo = page.locator(isReference ? '.site-header .brand img' : '.brand-logo img');
  await logo.evaluate(image => image.decode());
  await page.evaluate(() => document.fonts.ready);
  const screenshot = await page.evaluate(isReference => {
    const prefix = isReference ? '.site-header' : '.brand-header';
    const header = document.querySelector(prefix);
    const inner = header.querySelector(isReference ? '.header-inner' : '.brand-header-inner');
    const logo = header.querySelector(isReference ? '.brand' : '.brand-logo');
    const toggle = header.querySelector(isReference ? '.menu-toggle' : '.brand-menu-toggle');
    const image = logo.querySelector('img');
    return {
      headerHeight: header.getBoundingClientRect().height,
      headerColor: getComputedStyle(header).backgroundColor,
      headerPosition: getComputedStyle(header).position,
      headerRightInset: Number.parseFloat(getComputedStyle(inner).paddingRight),
      logoWidth: logo.getBoundingClientRect().width,
      logoHeight: logo.getBoundingClientRect().height,
      logoX: logo.getBoundingClientRect().x,
      logoPadding: getComputedStyle(logo).padding,
      logoColor: getComputedStyle(logo).backgroundColor,
      logoNatural: [image.naturalWidth, image.naturalHeight],
      imagePath: new URL(image.currentSrc).pathname,
      menuVisible: getComputedStyle(toggle).display !== 'none',
      menuWidth: toggle.getBoundingClientRect().width,
      menuHeight: toggle.getBoundingClientRect().height,
    };
  }, isReference);

  if (verifyHash) {
    const origin = new URL(page.url()).origin;
    const response = await page.request.get(new URL(screenshot.imagePath, origin).href, { maxRedirects: 0 });
    assert.ok(response.ok(), 'The official artwork loads.');
    assert.equal(createHash('sha256').update(await response.body()).digest('hex'), anniversaryHash, 'Identical GeoWeb anniversary artwork bytes.');
  }

  const hero = page.locator(isReference ? '.career-hero' : '#main-content > section').first();
  const title = hero.getByRole('heading', { level: 1 });
  const lead = hero.locator('p').first();
  const action = hero.getByRole('link', { name: isReference ? 'Explore career opportunities' : 'Explore open roles' });
  const sectionTitle = isReference ? page.locator('.editorial-grid > aside h2').first() : page.getByRole('heading', { name: 'Current opportunities' });

  const { menuVisible } = screenshot;
  if (menuVisible) await page.locator(isReference ? '.menu-toggle' : '.brand-menu-toggle').click();
  const navigationLabel = isReference
    ? page.locator('.main-nav > a').first()
    : page.locator(menuVisible ? '.brand-mobile-menu' : '.brand-header-trust').getByText('Secure & Confidential', { exact: true });
  const nav = await computed(navigationLabel, [...textProperties, 'color']);
  if (menuVisible) await page.keyboard.press('Escape');

  const button = await computed(action, buttonProperties);
  await action.hover();
  // Let the reduced-motion transition flush before sampling the resolved color.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const hover = await computed(action, ['backgroundColor', 'color']);

  return {
    header: screenshot,
    nav,
    title: await computed(title, textProperties),
    lead: await computed(lead, [...textProperties, 'color']),
    button,
    hover,
    icon: await computed(action.locator('svg'), ['width', 'height']),
    sectionTitle: await computed(sectionTitle, textProperties),
    body: await computed(page.locator('body'), textProperties),
  };
}

function assertContract(actual, width) {
  const mobile = width <= 1150;
  const phone = width <= 640;
  const logoWidth = width <= 360 ? 198 : phone ? 216 : mobile ? 235 : 260;
  const header = actual.header;
  const label = `${width}px`;
  for (const [key, value] of Object.entries({
    headerHeight: phone ? 72 : 78,
    headerRightInset: phone ? 16 : mobile ? 24 : Math.min(72, Math.max(24, width * 0.045)),
    logoWidth,
    logoHeight: phone ? 82 : 90,
    logoX: 0,
    menuWidth: mobile ? 48 : 0,
    menuHeight: mobile ? 48 : 0,
  })) near(header[key], value, `${label} header ${key}`);
  assert.equal(header.headerPosition, 'sticky');
  assert.equal(header.headerColor, ink);
  assert.equal(header.logoColor, yellow);
  assert.equal(header.logoPadding, phone ? '10px 14px' : '10px 18px');
  assert.deepEqual(header.logoNatural, [906, 300]);
  assert.equal(header.menuVisible, mobile);

  const navSize = phone ? 23 : mobile ? 25 : 14;
  checkStyle(actual.nav, {
    fontFamily: display,
    fontSize: navSize,
    fontWeight: mobile ? '500' : '600',
    lineHeight: navSize * (mobile ? 1.3 : 1.4),
    letterSpacing: navSize * (mobile ? -0.02 : 0.025),
    color: navText,
  }, `${label} masthead label`);

  const titleSize = phone ? 44 : Math.min(64, Math.max(40, width * 0.044));
  checkStyle(actual.title, {
    fontFamily: display,
    fontSize: titleSize,
    fontWeight: '600',
    lineHeight: titleSize * 1.08,
    letterSpacing: titleSize * -0.04,
  }, `${label} hero title`);

  const leadSize = width <= 900 ? 18 : 20;
  checkStyle(actual.lead, { fontFamily: body, fontSize: leadSize, lineHeight: leadSize * 1.75, color: 'rgb(216, 220, 229)' }, `${label} hero lead`);
  checkStyle(actual.button, {
    fontFamily: body,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19.6,
    backgroundColor: yellow,
    color: ink,
    minHeight: 52,
    paddingTop: 14,
    paddingRight: 24,
    columnGap: 24,
    borderTopLeftRadius: 2,
  }, `${label} hero CTA`);
  assert.deepEqual(actual.hover, { backgroundColor: 'rgb(255, 223, 45)', color: 'rgb(69, 75, 94)' });
  assert.deepEqual(actual.icon, { width: '19px', height: '19px' });

  const sectionTitleSize = Math.min(40, Math.max(28, width * 0.027));
  checkStyle(actual.sectionTitle, {
    fontFamily: display,
    fontSize: sectionTitleSize,
    fontWeight: '600',
    lineHeight: sectionTitleSize * 1.18,
    letterSpacing: sectionTitleSize * -0.04,
  }, `${label} section heading`);
  const bodySize = phone ? 16 : 17;
  checkStyle(actual.body, { fontFamily: body, fontSize: bodySize, lineHeight: bodySize * 1.7 }, `${label} body`);
}

function assertRenderedParity(actual, official, width) {
  const { imagePath: _a, ...portalHeader } = actual.header;
  const { imagePath: _b, ...officialHeader } = official.header;
  for (const [key, value] of Object.entries(portalHeader)) {
    if (typeof value === 'number') near(value, officialHeader[key], `${width}px live GeoWeb masthead ${key}`);
    else assert.deepEqual(value, officialHeader[key], `${width}px live GeoWeb masthead ${key}`);
  }
  checkStyle(actual.title, official.title, `${width}px live GeoWeb hero title`);
  checkStyle(actual.lead, pick(official.lead, ['fontFamily', 'fontSize', 'lineHeight']), `${width}px live GeoWeb hero lead`);
  checkStyle(actual.button, official.button, `${width}px live GeoWeb primary CTA`);
  checkStyle(actual.nav, official.nav, `${width}px live GeoWeb masthead typography`);
  checkStyle(actual.sectionTitle, official.sectionTitle, `${width}px live GeoWeb section heading`);
  assert.deepEqual(actual.icon, official.icon, `${width}px live GeoWeb CTA icon size`);
  assert.deepEqual(actual.hover, official.hover, `${width}px live GeoWeb CTA hover color`);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

async function inspect(target, width, isReference, verifyHash) {
  const context = await browser.newContext({ viewport: { width, height: 1050 }, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const request = route.request();
    return new URL(request.url()).origin === target.origin && ['GET', 'HEAD'].includes(request.method())
      ? route.continue()
      : route.abort('blockedbyclient');
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  try {
    await page.goto(new URL(isReference ? '/careers' : '/', target).href, { waitUntil: 'domcontentloaded' });
    return await measure(page, isReference, verifyHash);
  } finally {
    await context.close();
  }
}

try {
  for (const width of [320, 390, 640, 641, 768, 900, 901, 1150, 1151, 1440, 1920]) {
    const actual = await inspect(portal, width, false, width === 320);
    assertContract(actual, width);
    if (reference) assertRenderedParity(actual, await inspect(reference, width, true, width === 320), width);
    console.log(`PASS ${width}px: GeoWeb masthead, typography, and calls to action${reference ? ' match the rendered reference' : ' match the pinned design'}.`);
  }
} finally {
  await browser.close();
}
