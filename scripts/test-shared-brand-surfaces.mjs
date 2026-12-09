import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { selectApplicationTask } from './application-navigation-test-helpers.mjs';

// Uses an isolated preview and synthetic local storage only.
const base = new URL(process.env.TEST_BASE_URL || 'http://127.0.0.1:4174');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Only test a local preview.');
assert.ok(['http:', 'https:'].includes(base.protocol), 'Use a local HTTP(S) preview.');
assert.equal(base.username + base.password, '', 'Test URLs must not include credentials.');
const screenshotDir = process.env.BRAND_SURFACES_SCREENSHOT_DIR;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const jobTitle = 'Synthetic Geotechnical Engineer';
const applicant = { firstName: 'Synthetic', lastName: 'Applicant', email: 'candidate@example.invalid' };
const fixture = {
  'geolabs_data_version': 'original-content-v1',
  'geolabs_jobs': JSON.stringify([{
    id: 'brand-surface-job', externalId: 'BRAND-TEST', title: jobTitle,
    department: 'Engineering', office: 'Waipahu, HI', employmentType: 'full_time',
    status: 'published', publishedDate: '2026-07-15T10:00:00.000Z',
    description: 'Solely for visual regression tests. No recruitment or application is involved.',
  }]),
  'geolabs_applications': JSON.stringify([{
    ...applicant, id: 'brand-surface-application', stage: 'applied', status: 'active', isDraft: false,
    requisitionTitle: jobTitle, requisitionId: 'brand-surface-job',
    submittedAt: '2026-08-10T12:00:00-10:00', applicationData: applicant,
  }]),
  'geolabs_current_user': JSON.stringify({ id: 'brand-surface-admin', email: 'admin@example.invalid', full_name: 'Brand Reviewer', role: 'admin' }),
};

const ink = 'rgb(45, 49, 66)';
const muted = 'rgb(96, 102, 118)';
const white = 'rgb(255, 255, 255)';
const yellow = 'rgb(244, 205, 0)';
const skyGray = 'rgb(134, 139, 153)';
const focus = 'rgb(128, 96, 0)';
const body = '"DM Sans", sans-serif';
const display = 'Montserrat, sans-serif';

function near(actual, expected, label) {
  assert.ok(Math.abs(Number.parseFloat(actual) - expected) < 0.1, `${label}: expected ${expected}px; got ${actual}.`);
}

async function style(locator) {
  return locator.evaluate(element => {
    const c = getComputedStyle(element);
    const { left, right, height } = element.getBoundingClientRect();
    return {
      family: c.fontFamily, size: c.fontSize, weight: c.fontWeight, leading: c.lineHeight,
      tracking: c.letterSpacing, color: c.color, background: c.backgroundColor,
      radius: c.borderTopLeftRadius, border: c.borderTopColor, height, left, right,
    };
  });
}

function checkHeading(heading, width, label) {
  const size = Math.max(21, Math.min(width * 0.0165, 26));
  assert.equal(heading.family, display, `${label} title family`);
  assert.equal(heading.weight, '600', `${label} title weight`);
  assert.equal(heading.color, ink, `${label} title slate`);
  near(heading.size, size, `${label} title size`);
  near(heading.leading, size * 1.3, `${label} title line-height`);
  near(heading.tracking, -size * 0.025, `${label} title tracking`);
}

function checkField(field, label) {
  assert.equal(field.family, body, `${label} field family`);
  assert.equal(field.weight, '400', `${label} field weight`);
  assert.equal(field.color, ink, `${label} field slate`);
  assert.equal(field.background, white, `${label} field background`);
  assert.equal(field.border, skyGray, `${label} field border`);
  near(field.radius, 2, `${label} field radius`);
  near(field.size, 16, `${label} field size`);
  near(field.leading, 24, `${label} field line-height`);
  assert.ok(field.height >= 44, `${label} field touch target`);
}

function checkAction(action, label, { selected = false, primary = false } = {}) {
  assert.equal(action.family, body, `${label} action family`);
  assert.equal(action.weight, '600', `${label} action weight`);
  near(action.size, 14, `${label} action size`);
  near(action.leading, 19.6, `${label} action line-height`);
  near(action.radius, 2, `${label} action radius`);
  assert.ok(action.height >= 44, `${label} action touch target`);
  assert.equal(action.color, primary ? white : ink, `${label} action text`);
  assert.equal(action.background, primary ? ink : selected ? yellow : white, `${label} action background`);
}

async function checkFieldFocus(page, locator, label) {
  await locator.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  // Even with reduced motion, the transition's computed color settles on paint.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const indicator = await locator.evaluate(element => {
    const computed = getComputedStyle(element);
    return { visible: element.matches(':focus-visible'), border: computed.borderTopColor, shadow: computed.boxShadow };
  });
  assert.ok(indicator.visible, `${label}: the field is keyboard focusable.`);
  assert.ok(indicator.border === focus || indicator.shadow.includes(focus), `${label}: keyboard focus displays the shared dark-gold indicator.`);
  await locator.blur();
}

async function checkFrame(page, label, ...elements) {
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    overflow: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) - document.documentElement.clientWidth,
  }));
  assert.ok(dimensions.overflow <= 1, `${label}: no horizontal document overflow`);
  for (const { left, right } of elements) {
    assert.ok(left >= -1 && right <= dimensions.width + 1, `${label}: representative content remains inside the viewport (${left}–${right}).`);
  }
}

async function capture(page, stem, anchor) {
  if (!screenshotDir) return;
  await page.evaluate(() => document.fonts.ready);
  // Wait for the tested content rather than decorative Framer Motion layers.
  await anchor.scrollIntoViewIfNeeded();
  const handle = await anchor.elementHandle();
  try {
    await page.waitForFunction(element => {
      for (let node = element; node; node = node.parentElement) {
        if (Number(getComputedStyle(node).opacity) < 0.999) return false;
      }
      return true;
    }, handle);
  } finally {
    await handle.dispose();
  }
  await page.screenshot({ path: join(screenshotDir, `${stem}.png`), animations: 'disabled' });
}

async function run(width) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const writes = [];
  const errors = [];
  await context.route('**/*', route => {
    const request = route.request();
    if (!['GET', 'HEAD'].includes(request.method())) writes.push(request.method());
    return new URL(request.url()).origin === base.origin && ['GET', 'HEAD'].includes(request.method())
      ? route.continue()
      : route.abort('blockedbyclient');
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.addInitScript(({ origin, fixture }) => {
    if (location.origin !== origin || localStorage.getItem('brand-surface-fixture')) return;
    for (const [key, value] of Object.entries(fixture)) localStorage.setItem(key, value);
    localStorage.setItem('brand-surface-fixture', '1');
  }, { origin: base.origin, fixture });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(new URL('/#open-roles', base).href);
    const faces = await page.evaluate(async () => {
      const loaded = await Promise.all([document.fonts.load('600 21px Montserrat'), document.fonts.load('400 16px "DM Sans"')]);
      return loaded.map(list => list.some(face => face.status === 'loaded'));
    });
    assert.deepEqual(faces, [true, true], 'Self-hosted Montserrat and DM Sans load in the browser.');
    const jobHeading = await style(page.getByRole('heading', { name: jobTitle, exact: true }));
    const searchPositions = page.getByRole('searchbox', { name: 'Search open positions' });
    const jobSearch = await style(searchPositions);
    const departments = page.getByRole('button', { name: 'All Departments', exact: true });
    assert.equal(await departments.getAttribute('aria-pressed'), 'true');
    const jobFilter = await style(departments);
    const jobAction = await style(page.getByRole('link', { name: 'General Application', exact: true }));
    checkHeading(jobHeading, width, 'Public board');
    checkField(jobSearch, 'Public board');
    checkAction(jobFilter, 'Department filter', { selected: true });
    checkAction(jobAction, 'General application', { primary: true });
    await checkFrame(page, 'Public board', jobHeading, jobSearch, jobFilter, jobAction);
    await checkFieldFocus(page, searchPositions, 'Search positions');
    await capture(page, `board-${width}`, page.getByRole('heading', { name: 'Current opportunities' }));

    await page.goto(new URL('/apply', base).href);
    await page.getByRole('button', { name: 'Begin General Application', exact: true }).click();
    await selectApplicationTask(page, 'Personal information');
    await page.mouse.move(0, 0);
    const personalInformation = page.getByRole('heading', { name: 'General Information', exact: true });
    const formHeading = await style(personalInformation);
    const firstName = page.getByRole('textbox', { name: /^First Name/ });
    const appField = await style(firstName);
    const label = await style(page.locator(`label[for=${JSON.stringify(await firstName.getAttribute('id'))}]`));
    const support = await style(page.getByText('Your personal contact details.', { exact: true }));
    const next = await style(page.getByRole('button', { name: 'Continue', exact: true }));
    checkHeading(formHeading, width, 'Application');
    checkField(appField, 'Application');
    checkAction(next, 'Continue', { primary: true });
    assert.equal(label.family, body, 'Application label family');
    assert.equal(label.color, ink, 'Application label color');
    near(label.size, 14, 'Application label size');
    assert.equal(support.family, body, 'Application description family');
    assert.equal(support.color, muted, 'Application description color');
    await checkFrame(page, 'Application', formHeading, appField, next);
    await checkFieldFocus(page, firstName, 'First name');
    await capture(page, `application-${width}`, personalInformation);

    await page.goto(new URL('/admin', base).href);
    const pipelineTitle = page.getByRole('heading', { name: 'Hiring Pipeline', exact: true });
    const pipeline = await style(pipelineTitle);
    checkHeading(pipeline, width, 'HR dashboard');
    await checkFrame(page, 'HR dashboard', pipeline);
    await capture(page, `dashboard-${width}`, pipelineTitle);

    await page.goto(new URL('/admin/jobs', base).href);
    const searchOpenings = page.getByRole('searchbox', { name: 'Search job openings' });
    const adminSearch = await style(searchOpenings);
    const newOpening = await style(page.getByRole('link', { name: 'New Opening', exact: true }));
    checkField(adminSearch, 'HR jobs');
    checkAction(newOpening, 'New opening', { primary: true });
    await checkFrame(page, 'HR jobs', adminSearch, newOpening);
    await checkFieldFocus(page, searchOpenings, 'Search job openings');
    await capture(page, `jobs-${width}`, searchOpenings);

    await page.goto(new URL('/admin/applications', base).href);
    await page.getByText(`${applicant.firstName} ${applicant.lastName}`, { exact: true }).waitFor();
    const searchApplications = page.getByRole('searchbox', { name: 'Search applications' });
    const candidateSearch = await style(searchApplications);
    const stageButton = page.getByRole('button', { name: 'All Stages', exact: true });
    assert.equal(await stageButton.getAttribute('aria-pressed'), 'true');
    const stages = await style(stageButton);
    const refresh = await style(page.getByRole('button', { name: 'Refresh', exact: true }));
    checkField(candidateSearch, 'HR applications');
    checkAction(refresh, 'Refresh applications');
    assert.equal(stages.background, yellow, 'Selected HR stage filters use the same yellow.');
    assert.equal(stages.color, ink, 'Selected HR stage filters use the same slate text.');
    assert.ok(stages.height >= 44, 'Selected HR stage filters keep a 44px minimum target.');
    await checkFrame(page, 'HR applications', candidateSearch, stages, refresh);
    await capture(page, `applications-${width}`, searchApplications);

    assert.deepEqual(errors, [], 'No browser errors');
    assert.deepEqual(writes, [], 'No requests to change data, submit applications, or send email');
    console.log(`PASS ${width}px: shared headings, fields, actions, palette, and viewport bounds across Careers, application, and HR.`);
  } finally {
    await context.close();
  }
}

try {
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  for (const width of [390, 1440]) await run(width);
} finally {
  await browser.close();
}
