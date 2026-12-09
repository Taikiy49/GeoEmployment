import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:4174';
const screenshotDir = process.env.ADMIN_NAV_SCREENSHOT_DIR;
const primaryLinks = ['Overview', 'Job Openings', 'Applications'];
const compactPages = {
  '/admin': { key: 'overview', heading: 'Hiring Overview', subtitle: /^(HR workspace|Geolabs, Inc\. — Applicant Tracking System)$/i },
  '/admin/jobs': { key: 'jobs', heading: 'Job Openings', subtitle: /^\d+ total · \d+ published$/i },
  '/admin/applications': { key: 'applications', heading: 'Applications', subtitle: /^\d+ results? of \d+ total$/i },
};
const stages = ['Applied', 'Hired', 'Rejected'];
const rejectionReason = 'Synthetic rejection review: documented qualification not met.';
const canceledReason = 'This canceled draft must not be saved.';
const serverMode = Boolean(process.env.TEST_AUTH_COOKIE);
const accountName = serverMode ? 'Lola Test' : 'Taiki Yamashita';
const hostname = new URL(baseUrl).hostname;
if (serverMode) assert.ok(hostname.endsWith('.localhost'), 'Real admin workflow tests must target an isolated .localhost server.');
const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true, args: serverMode ? [`--host-resolver-rules=MAP ${hostname} 127.0.0.1`] : [] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(7000);
const browserErrors = [];
page.on('pageerror', error => browserErrors.push(error.message));
const apiRequests = [];
const apiResponses = [];
page.on('request', request => {
  if (request.url().includes('/api/admin/')) apiRequests.push({ method: request.method(), path: new URL(request.url()).pathname });
});
page.on('response', response => {
  if (response.url().includes('/api/admin/')) apiResponses.push({ method: response.request().method(), path: new URL(response.url()).pathname, status: response.status() });
});

const accountButton = () => page.getByRole('button', { name: new RegExp(accountName) });
const signOut = () => page.getByRole('menuitem', { name: 'Sign Out', exact: true });
const assertSignOutHidden = async () => {
  assert.equal(await page.getByRole('button', { name: 'Sign Out', exact: true }).count(), 0, 'Sign Out is not a separate sidebar button.');
  await signOut().waitFor({ state: 'hidden' });
};
const closeAccountMenu = async () => {
  await page.waitForFunction(() => document.activeElement?.closest('[role="menu"]'));
  // Mouse-open first focuses the menu container. Enter the item with the
  // keyboard and wait for Radix to finish updating the focus state.
  await page.keyboard.press('ArrowDown');
  await signOut().and(page.locator(':focus[data-highlighted]')).waitFor();
  await page.keyboard.press('Escape');
  await assertSignOutHidden();
  await page.waitForFunction(name => {
    const button = document.activeElement;
    return button?.matches('button[aria-haspopup="menu"]') && button.textContent.includes(name);
  }, accountName);
};

const assertCenteredBrand = async (container) => {
  const name = container.getByText('Geolabs, Inc.', { exact: true });
  await name.waitFor();
  const lockup = name.locator('..');
  assert.equal(await lockup.locator('img').evaluate(image => image.complete && image.naturalWidth > 0), true, 'The Geolabs logo loaded.');
  assert.equal(await container.getByText(/HR Admin Portal|Geolabs, Inc\. HR/).count(), 0);
  const [brandBox, containerBox] = await Promise.all([lockup.boundingBox(), container.boundingBox()]);
  assert.ok(Math.abs(brandBox.x + brandBox.width / 2 - (containerBox.x + containerBox.width / 2)) < 2, 'The logo and name are centered together.');
};

const assertCompactPage = async (route) => {
  const { heading: name, subtitle } = compactPages[route];
  const main = page.getByRole('main');
  const heading = main.getByRole('heading', { name, level: 1, exact: true });
  await heading.waitFor();
  const box = await heading.boundingBox();
  assert.ok(box && box.width <= 1 && box.height <= 1, `${name} remains accessible without occupying space.`);
  assert.equal(await main.getByText(subtitle).count(), 0, `${name} no longer displays the title block subtitle.`);
};

const waitForOverviewMotion = () => page.waitForFunction(() => [...document.querySelectorAll('main [style*="opacity"]')]
  .every(element => Number(getComputedStyle(element).opacity) === 1));

try {
  if (serverMode) {
    const separator = process.env.TEST_AUTH_COOKIE.indexOf('=');
    assert.ok(separator > 0, 'TEST_AUTH_COOKIE must include its cookie name.');
    await page.context().addCookies([{
      name: process.env.TEST_AUTH_COOKIE.slice(0, separator), value: process.env.TEST_AUTH_COOKIE.slice(separator + 1),
      url: baseUrl, httpOnly: true, sameSite: 'Lax',
    }]);
    // No network calls outside the isolated server are part of this workflow.
    await page.route('**/*', async route => {
      const request = route.request();
      if (new URL(request.url()).hostname !== hostname) return route.abort();
      // Exercise a normal slow save so a test cannot mistake typed textarea
      // content for a saved recruiter note and reload before the request lands.
      if (request.method() === 'PATCH' && new URL(request.url()).pathname === '/api/admin/applications/app-admin-test'
        && request.postDataJSON()?.recruiterNotes) await new Promise(resolve => setTimeout(resolve, 250));
      return route.continue();
    });
  }
  await page.goto(baseUrl);
  if (!serverMode) await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('geolabs_current_user', JSON.stringify({ id: 'admin-test', email: 'tyamashita@geolabs.net', full_name: 'Taiki Yamashita', role: 'admin' }));
    localStorage.setItem('geolabs_applications', JSON.stringify([{
      id: 'app-admin-test', firstName: 'Admin', lastName: 'Workflow', email: 'admin.workflow@example.com',
      status: 'active', isDraft: false, stage: 'phone_screen', submittedAt: '2026-08-10T12:00:00-10:00',
      requisitionTitle: 'Engineering Technician or Trainee (Field)', applicationData: { firstName: 'Admin', lastName: 'Workflow', email: 'admin.workflow@example.com' },
      documents: [
        { key: 'complete-application', label: 'Complete Employment Application', url: '/test-main.pdf', restricted: false },
        { key: 'eeo-survey', label: 'EEO Voluntary Self-Identification Survey', url: '/test-eeo.pdf', restricted: true },
      ],
      recruiterNotes: [], stageHistory: [], auditTrail: [],
    }]));
  });

  await page.goto(`${baseUrl}/admin`);
  console.log('Checking overview and navigation...');
  await assertCompactPage('/admin');
  const pipeline = page.getByRole('heading', { name: 'Hiring Pipeline' }).locator('../..');
  for (const stage of stages) await pipeline.getByText(stage, { exact: true }).waitFor();
  assert.doesNotMatch(await pipeline.innerText(), /under review|phone screen|interview|offer|withdrawn/i);
  assert.deepEqual(await page.getByRole('navigation').getByRole('link').allTextContents(), primaryLinks);
  assert.equal(await page.locator('nav a[aria-current="page"]').count(), 1, 'Only one navigation item should be active.');
  await assertCenteredBrand(page.locator('aside:visible'));
  await accountButton().waitFor();
  await page.getByRole('link', { name: 'Applicant Portal', exact: true }).waitFor();
  await assertSignOutHidden();
  if (screenshotDir) {
    await waitForOverviewMotion();
    await page.screenshot({ path: join(screenshotDir, 'admin-nav-desktop.png') });
  }
  await accountButton().hover();
  assert.equal(await accountButton().getAttribute('aria-expanded'), 'false', 'Hovering over the account name must not open the menu.');
  await accountButton().click();
  await signOut().waitFor({ state: 'visible' });
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-account-menu-desktop.png') });
  await closeAccountMenu();
  await accountButton().press('Enter');
  await signOut().waitFor({ state: 'visible' });
  await closeAccountMenu();

  await page.getByRole('link', { name: 'Applications', exact: true }).click();
  console.log('Checking application search and detail actions...');
  await assertCompactPage('/admin/applications');
  await page.getByRole('row').filter({ hasText: 'Admin Workflow' }).waitFor();
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-applications-desktop.png') });
  await page.getByRole('searchbox', { name: 'Search applications' }).fill('Admin Workflow');
  const stageFilters = page.getByRole('group', { name: 'Filter by application stage' }).getByRole('button');
  assert.deepEqual((await stageFilters.allTextContents()).map(label => label.trim().replace(/\s*\(\d+\)$/, '').toLowerCase()),
    ['all stages', ...stages.map(stage => stage.toLowerCase())], 'The list offers only the three current stages.');
  await stageFilters.filter({ hasText: /^applied\b/i }).click();
  await page.getByRole('row').filter({ hasText: 'Admin Workflow' }).getByText('Applied', { exact: true }).filter({ visible: true }).waitFor();
  await page.getByRole('link', { name: /Review/ }).click();
  await page.getByRole('heading', { name: 'Admin Workflow' }).waitFor();
  if (serverMode) {
    const education = page.getByRole('heading', { name: 'Education', exact: true }).locator('..');
    await education.getByText('Synthetic High School · Waipahu, HI', { exact: true }).waitFor();
    await education.getByText('Synthetic University', { exact: true }).waitFor();
    assert.equal(await education.locator('.border-l-2').count(), 2, 'No blank card for an entry with only a legacy education year.');
    assert.doesNotMatch(await education.innerText(), /\b(?:1988|1994|1977)\b/, 'Legacy dates are not shown to HR.');
  }
  const rejectedButton = page.getByRole('button', { name: 'Rejected', exact: true });
  const stageControls = page.getByRole('group', { name: 'Move Candidate' }).getByRole('button');
  assert.deepEqual((await stageControls.allTextContents()).map(label => label.trim()), stages);
  const currentStage = name => page.getByRole('heading', { name: 'Admin Workflow' }).locator('..').getByText(name, { exact: true });
  await currentStage('Applied').waitFor();
  const detailUrl = page.url();
  const dialog = page.getByRole('dialog');
  const reasonInput = dialog.getByRole('textbox', { name: 'Rejection reason (optional)', exact: true });
  const confirmRejection = dialog.getByRole('button', { name: /yes, move to rejected/i });
  const cancelRejection = dialog.getByRole('button', { name: 'Cancel', exact: true });
  const stageChanges = () => apiRequests.filter(request => request.method === 'PATCH'
    && request.path === '/api/admin/applications/app-admin-test').length;
  const stageChangesBeforeCancel = stageChanges();
  await rejectedButton.press('Enter');
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Cancel');
  await page.keyboard.press('Tab');
  assert.equal(await confirmRejection.evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await reasonInput.evaluate(input => input === document.activeElement), true, 'Tab wraps to the reason and does not leave the dialog.');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await confirmRejection.evaluate(button => button === document.activeElement), true, 'Shift+Tab wraps in the other direction.');
  await reasonInput.fill(canceledReason);
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-rejection-desktop.png') });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Rejected');
  await currentStage('Applied').waitFor();
  assert.equal(stageChanges(), stageChangesBeforeCancel, 'Cancel must never send a stage update.');
  await page.reload();
  await currentStage('Applied').waitFor();
  assert.equal(await page.getByText(canceledReason, { exact: true }).count(), 0);

  await page.setViewportSize({ width: 390, height: 844 });
  await rejectedButton.click();
  await reasonInput.waitFor();
  assert.equal(await reasonInput.inputValue(), '', 'The canceled reason is not restored when reopening the dialog.');
  assert.equal(await reasonInput.getAttribute('required'), null, 'HR can reject without giving a reason.');
  const mobileDialog = await reasonInput.boundingBox();
  assert.ok(mobileDialog && mobileDialog.x >= 0 && mobileDialog.x + mobileDialog.width <= 390,
    'The rejection reason stays within the mobile viewport.');
  assert.equal(await confirmRejection.isEnabled(), true, 'HR can confirm a rejection with a blank reason.');
  await reasonInput.fill(canceledReason);
  await cancelRejection.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(stageChanges(), stageChangesBeforeCancel, 'Cancel button must not send a stage update.');
  await rejectedButton.click();
  assert.equal(await reasonInput.inputValue(), '', 'Clicking Cancel also discards the draft reason.');
  await reasonInput.fill(rejectionReason);
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-rejection-mobile.png') });
  const stageResponse = serverMode ? page.waitForResponse(response => response.request().method() === 'PATCH'
    && new URL(response.url()).pathname === '/api/admin/applications/app-admin-test'
    && response.request().postDataJSON()?.stage === 'rejected') : null;
  await confirmRejection.click();
  if (stageResponse) {
    const response = await stageResponse;
    assert.equal(response.status(), 200, 'The candidate stage update must succeed.');
    assert.equal(response.request().postDataJSON()?.rejectionReason, rejectionReason);
    const { application } = await response.json();
    assert.equal(application.stage, 'rejected');
    assert.equal(application.stageHistory.at(-1).rejectionReason, rejectionReason);
  }
  await dialog.waitFor({ state: 'hidden' });
  const savedStage = currentStage('Rejected');
  await savedStage.waitFor();
  const history = page.getByRole('heading', { name: 'Stage History', exact: true }).locator('..');
  await history.getByText(rejectionReason, { exact: true }).waitFor();
  assert.match(await history.innerText(), /rejection reason/i);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByPlaceholder('Add a recruiter note...').fill('Reviewed during automated admin workflow test.');
  if (process.env.TEST_ADMIN_TRACE) console.log('Typed-note text matches before saving:', await page.getByText('Reviewed during automated admin workflow test.', { exact: true }).evaluateAll(nodes => nodes.map(node => node.tagName)));
  const noteResponse = serverMode ? page.waitForResponse(response => response.request().method() === 'PATCH'
    && new URL(response.url()).pathname === '/api/admin/applications/app-admin-test'
    && Boolean(response.request().postDataJSON()?.recruiterNotes)) : null;
  await page.getByRole('button', { name: 'Save recruiter note', exact: true }).click();
  if (noteResponse) {
    const response = await noteResponse;
    assert.equal(response.status(), 200, 'The recruiter note update must succeed.');
    assert.equal((await response.json()).application.recruiterNotes.at(-1).note, 'Reviewed during automated admin workflow test.');
  }
  const savedNote = page.locator('p').filter({ hasText: /^Reviewed during automated admin workflow test\.$/ });
  await savedNote.waitFor();
  await page.waitForFunction(() => document.querySelector('textarea[placeholder="Add a recruiter note..."]')?.value === '');
  await page.reload();
  await savedNote.waitFor();
  await savedStage.waitFor();
  await history.getByText(rejectionReason, { exact: true }).waitFor();
  assert.equal(await page.getByText(rejectionReason, { exact: true }).count(), 1, 'The reason only appears in internal Stage History.');
  assert.equal(await page.getByText(canceledReason, { exact: true }).count(), 0);
  assert.equal(await page.getByText('Complete Employment Application (Restricted)', { exact: true }).count(), 0);
  await page.getByText('Complete Employment Application', { exact: true }).waitFor();
  await page.getByText('EEO Voluntary Self-Identification Survey (Restricted)', { exact: true }).waitFor();
  if (serverMode) {
    const links = page.getByRole('link').filter({ hasText: /Complete Employment Application|EEO Voluntary Self-Identification Survey|View \/ Download Resume/ });
    assert.equal(await links.count(), 3);
    for (const link of await links.all()) {
      const path = await link.getAttribute('href');
      const response = await page.evaluate(async url => {
        const result = await fetch(url);
        return { status: result.status, headers: Object.fromEntries(result.headers), text: await result.text() };
      }, path);
      assert.equal(response.status, 200, `Saved attachment should load: ${path}`);
      assert.match(response.headers['content-type'], /application\/pdf/);
      assert.equal(response.headers['cache-control'], 'private, no-store');
      assert.match(response.text, /^%PDF-/);
      assert.equal(response.text.includes(rejectionReason), false, 'The rejection reason is not part of any original attachments.');
    }
  }

  await page.getByRole('link', { name: 'Applications', exact: true }).click();
  await stageFilters.filter({ hasText: /^rejected\b/i }).click();
  await page.getByRole('row').filter({ hasText: 'Admin Workflow' }).getByText('Rejected', { exact: true }).filter({ visible: true }).waitFor();
  assert.equal(await page.getByText(rejectionReason, { exact: true }).count(), 0, 'The reason does not appear in the application list.');

  await page.getByRole('link', { name: 'Job Openings' }).click();
  console.log('Checking job creation and publishing...');
  await assertCompactPage('/admin/jobs');
  await page.getByRole('searchbox', { name: 'Search job openings' }).waitFor();
  await page.getByRole('row').filter({ hasText: 'Staff Engineer' }).waitFor();
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-jobs-desktop.png') });
  await page.getByRole('link', { name: 'New Opening' }).click();
  const titleInput = page.getByLabel('Job Title', { exact: false });
  await titleInput.click();
  await page.keyboard.type('Admin Workflow Test Opening');
  assert.equal(await titleInput.inputValue(), 'Admin Workflow Test Opening', 'Typing must retain focus through every keystroke.');
  assert.equal(await titleInput.evaluate(input => document.activeElement === input), true);
  await page.locator('select').first().selectOption({ label: 'Engineering' });
  const descriptionInput = page.getByLabel('Job Description', { exact: false });
  await descriptionInput.click();
  await page.keyboard.type('A production-quality workflow test opening.');
  assert.equal(await descriptionInput.inputValue(), 'A production-quality workflow test opening.');
  const publishButton = page.getByRole('button', { name: 'Publish Opening', exact: true });
  assert.equal(await publishButton.isEnabled(), true, 'Publish should be enabled when required fields are complete.');
  await publishButton.click();
  await page.waitForURL(/\/admin\/jobs\/job-/);
  await page.getByRole('heading', { name: 'Admin Workflow Test Opening' }).waitFor();
  const createdJobUrl = page.url();
  await page.getByText('Published', { exact: true }).filter({ visible: true }).first().waitFor();

  await page.goto(`${baseUrl}/`);
  await page.getByText('Admin Workflow Test Opening', { exact: true }).waitFor();

  await page.goBack();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByPlaceholder('Describe the role, responsibilities, and team...').fill('Updated workflow test opening description.');
  await page.getByRole('button', { name: 'Save Draft' }).click();
  await page.getByText('Updated workflow test opening description.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByText('Paused', { exact: true }).filter({ visible: true }).first().waitFor();
  await page.goto(`${baseUrl}/`);
  assert.equal(await page.getByText('Admin Workflow Test Opening', { exact: true }).count(), 0, 'Paused openings must be hidden from applicants.');
  await page.goBack();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.getByText('Published', { exact: true }).filter({ visible: true }).first().waitFor();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByText('Closed', { exact: true }).first().waitFor();
  await page.reload();
  await page.getByText('Closed', { exact: true }).first().waitFor();
  if (serverMode) {
    const state = await page.evaluate(async id => (await fetch(`/api/admin/jobs/${id}`)).json(), createdJobUrl.split('/').at(-1));
    assert.equal(state.job.status, 'closed');
    assert.equal(state.job.description, 'Updated workflow test opening description.');
  }

  await page.goto(`${baseUrl}/admin/settings`);
  console.log('Checking access controls and mobile layout...');
  await page.getByRole('heading', { name: 'Access & Security' }).waitFor();
  assert.equal(await page.getByText('Invite HR Admin', { exact: true }).count(), 0);
  assert.equal(await page.getByText('Email Templates', { exact: true }).count(), 0);
  await page.goto(`${baseUrl}/admin/email-templates`);
  await page.waitForURL('**/admin/settings');

  await page.setViewportSize({ width: 390, height: 844 });
  const jobPath = new URL(createdJobUrl).pathname;
  for (const route of ['/admin', '/admin/jobs', jobPath, `${jobPath}/edit`, '/admin/applications', new URL(detailUrl).pathname, '/admin/settings']) {
    await page.goto(`${baseUrl}${route}`);
    await page.locator('main').waitFor();
    if (route === new URL(detailUrl).pathname) await savedStage.waitFor();
    if (route === jobPath) {
      await page.getByRole('heading', { name: 'Admin Workflow Test Opening', exact: true }).waitFor();
      if (screenshotDir) {
        await waitForOverviewMotion();
        await page.screenshot({ path: join(screenshotDir, 'admin-job-detail-mobile.png') });
      }
    }
    if (route === `${jobPath}/edit`) {
      await page.getByLabel('Job Title', { exact: false }).waitFor();
      if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-job-editor-mobile.png') });
    }
    if (compactPages[route]) {
      await assertCompactPage(route);
      if (route === '/admin/applications') {
        await page.getByRole('row').nth(1).waitFor();
        const filterRows = await page.getByRole('group', { name: 'Filter by application stage' }).getByRole('button')
          .evaluateAll(buttons => new Set(buttons.map(button => button.getBoundingClientRect().top)).size);
        assert.equal(filterRows, 1, 'The application filters fit on one row at 390px.');
      }
      if (screenshotDir) {
        if (route === '/admin') await waitForOverviewMotion();
        else await page.getByRole('row').nth(1).waitFor();
        await page.screenshot({ path: join(screenshotDir, `admin-${compactPages[route].key}-mobile.png`) });
      }
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const offenders = overflow > 1 ? await page.evaluate(() => [...document.querySelectorAll('body *')]
      .map(element => ({ tag: element.tagName, classes: element.className, right: element.getBoundingClientRect().right }))
      .filter(item => item.right > document.documentElement.clientWidth + 1)
      .slice(0, 5)) : [];
    assert.ok(overflow <= 1, `${route} must not overflow horizontally on mobile (overflow: ${overflow}px; offenders: ${JSON.stringify(offenders)}).`);
  }
  const openNavigation = page.getByRole('button', { name: 'Open navigation' });
  await assertCenteredBrand(openNavigation.locator('..'));
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-topbar-mobile.png') });
  await openNavigation.press('Enter');
  const mobileNav = page.getByRole('navigation');
  await mobileNav.waitFor({ state: 'visible' });
  await assertCenteredBrand(page.locator('aside:visible'));
  assert.deepEqual(await mobileNav.getByRole('link').allTextContents(), primaryLinks);
  await page.getByRole('link', { name: 'Applicant Portal', exact: true }).waitFor();
  await assertSignOutHidden();
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-nav-mobile.png') });
  await accountButton().click();
  await signOut().waitFor({ state: 'visible' });
  if (screenshotDir) await page.screenshot({ path: join(screenshotDir, 'admin-account-menu-mobile.png') });
  await closeAccountMenu();
  await mobileNav.getByRole('link', { name: 'Applications', exact: true }).click();
  await page.waitForURL('**/admin/applications');
  await mobileNav.waitFor({ state: 'hidden' });
  assert.deepEqual(browserErrors, [], 'Admin workflows should not produce uncaught browser errors.');
  if (serverMode) {
    assert.ok(apiRequests.some(request => request.method === 'PATCH' && request.path === '/api/admin/applications/app-admin-test'), 'Candidate updates must use the real server.');
    assert.ok(apiRequests.some(request => request.method === 'POST' && request.path === '/api/admin/jobs'), 'Job creation must use the real server.');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('geolabs_applications') || '[]').length), 0, 'Candidate data must not be seeded in browser storage for this test.');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await accountButton().click();
    const [logout] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/auth/logout'),
      page.waitForURL(url => url.pathname === '/'),
      signOut().click(),
    ]);
    assert.equal(logout.status(), 302);
    assert.equal(await page.evaluate(async () => (await (await fetch('/auth/session')).json()).authenticated), false);
  }
  console.log('Admin navigation, applications, stages, notes, files, jobs, public publishing, settings, redirects, responsive account menu, and mobile layout passed.');
} catch (error) {
  console.error('Admin workflow failure diagnostics:', JSON.stringify({ browserErrors, apiRequests, apiResponses }));
  if (serverMode) {
    const persisted = await page.evaluate(async () => {
      const response = await fetch('/api/admin/applications/app-admin-test');
      const data = await response.json();
      return { status: response.status, stage: data.application?.stage, noteCount: data.application?.recruiterNotes?.length };
    }).catch(() => null);
    console.error('Persisted synthetic candidate state:', JSON.stringify(persisted));
  }
  throw error;
} finally {
  await browser.close();
}
