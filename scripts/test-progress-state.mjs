import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { applicationTaskTrigger, inspectApplicationTask, selectApplicationTask } from './application-navigation-test-helpers.mjs';

const directory = await mkdtemp(join(tmpdir(), 'geolabs-progress-state-'));
process.env.APPLICATION_DATA_DIR = directory;
const { createPortalServer } = await import('../server/ec2-server.js');
const forbidden = () => { throw new Error('The progress tests do not submit applications or send email.'); };
const server = createPortalServer({ submit: forbidden, sendContinueEmail: forbidden });
let browser;
let base;
const validDay = '2026-06-01';
const fiveDigitDay = '10000-01-01';
const completeDraft = {
  applicationDate: validDay, positionAppliedFor: 'General Application', preferredLocation: 'Waipahu, HI',
  firstName: 'TEST', lastName: 'Progress', email: 'progress@example.invalid',
  address: '10 Synthetic Street', city: 'Waipahu', state: 'HI', zip: '96797',
  highestEducationLevel: 'associate', certifyInitials: 'TP', medInitials: 'TP', fcrInitials: 'TP',
  certificationAgreed: true, certificationSignature: 'TEST Progress', certificationDate: validDay,
  drugTestAgreed: true, drugTestSignature: 'TEST Progress', drugTestDate: validDay,
};
const progress = page => page.getByRole('navigation', { name: 'Application progress', exact: true });
const step = (page, label) => progress(page).getByRole('button', { name: new RegExp(`^(?:\\d+\\s+)?${label}$`) });
const progressBar = page => progress(page).getByRole('progressbar', { name: 'Application completion', exact: true });
const next = page => page.getByRole('button', { name: 'Continue', exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const office = page => page.getByRole('combobox', { name: 'Preferred Office Location', exact: true });
const submit = page => page.getByRole('button', { name: 'Submit Application', exact: true });
const openReview = async page => {
  await step(page, 'Review').click();
  await heading(page, 'Review & Submit').waitFor();
};
const completedAria = 'Required items complete';
const assertCompleteCount = async (page, count) => assert.match(await progressBar(page).getAttribute('aria-valuetext'), new RegExp(`^${count} of \\d+ required tasks complete$`));

async function savedState(page, { path = '/apply', data, stage, tasks, completed } = {}) {
  await page.goto(base + path);
  await page.evaluate(({ data, stage, tasks, completed, key }) => {
    if (data) localStorage.setItem(key, JSON.stringify(data));
    if (stage != null) localStorage.setItem(`${key}_step`, String(stage));
    if (tasks !== undefined) localStorage.setItem(`${key}_tasks`, JSON.stringify(tasks));
    if (completed) localStorage.setItem(`${key}_completed`, JSON.stringify(completed));
    localStorage.setItem(`${key}_flowVersion`, 'simple-v3');
  }, { data, stage, tasks, completed, key: `geolabs_application_${path.split('/')[2] || 'general'}` });
  await page.reload();
}

async function scenario(name, width, exercise) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', hasTouch: width < 500 });
  const errors = [];
  const blocked = [];
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === base && ['GET', 'HEAD'].includes(request.method())) return route.continue();
    blocked.push(`${request.method()} ${url.origin}${url.pathname}`);
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  try {
    await exercise(page);
    assert.deepEqual(errors, [], 'No unexpected browser errors.');
    assert.deepEqual(blocked, [], 'No mutation or external request should be attempted.');
    console.log(`PASS ${width}px: ${name}`);
  } finally {
    await context.close();
  }
}

try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://portal.localhost:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });

  await scenario('completion is based on valid required values, not visit history', 1440, async page => {
    await savedState(page, { stage: 1, tasks: { 1: 0 }, completed: [0, 1, 2, 3, 4, 5] });
    await heading(page, 'Resume').waitFor();
    await openReview(page);
    assert.equal(await submit(page).isDisabled(), true);
    assert.equal(await progressBar(page).getAttribute('aria-valuenow'), '0');
    await assertCompleteCount(page, 0);
    for (const stage of ['Your details', 'Experience', 'Requirements', 'Drug policy', 'Optional self-ID']) {
      assert.equal(await step(page, stage).getAttribute('aria-description'), null, `${stage} must not be complete after an empty draft jumps to Review.`);
    }
    await step(page, 'Your details').click();
    await selectApplicationTask(page, 'Position');
    await heading(page, 'Application Information').waitFor();
    const date = page.getByLabel(/^Date of Application\s*\*?$/i);
    const title = page.getByLabel(/^Position Applied For\s*\*?$/i);
    await date.fill('');
    await title.fill('Field Test Technician');
    await office(page).click();
    await page.getByRole('option', { name: 'Oʻahu — Waipahu, HI', exact: true }).click();
    assert.equal(await inspectApplicationTask(page, 'Position', 'aria-description'), null);
    await assertCompleteCount(page, 0);
    await date.fill(fiveDigitDay);
    assert.equal(await date.inputValue(), fiveDigitDay, 'Chromium must actually enter the five-digit date in the UI.');
    assert.equal(await inspectApplicationTask(page, 'Position', 'aria-description'), null);
    await openReview(page);
    await page.getByText(/Enter a valid date of application/).waitFor();
    await step(page, 'Your details').click();
    await date.fill(validDay);
    assert.equal(await inspectApplicationTask(page, 'Position', 'aria-description'), completedAria);
    await assertCompleteCount(page, 1);
    await selectApplicationTask(page, 'Personal information');
    assert.equal(await inspectApplicationTask(page, 'Position', 'aria-description'), completedAria);
    assert.equal(await inspectApplicationTask(page, 'Resume', 'aria-description'), null, 'An optional résumé must not be marked required-complete.');
    assert.equal(await step(page, 'Your details').getAttribute('aria-description'), null, 'The stage is incomplete until personal information is valid too.');
    await selectApplicationTask(page, 'Position');
    await title.fill('');
    assert.equal(await inspectApplicationTask(page, 'Position', 'aria-description'), null);
    await assertCompleteCount(page, 0);
  });

  await scenario('signed and optional date validation blocks only invalid nonblank answers', 390, async page => {
    await savedState(page, { stage: 6, data: completeDraft });
    await heading(page, 'Review & Submit').waitFor();
    assert.equal(await submit(page).isEnabled(), true, 'The valid draft starts ready despite optional self-ID being unanswered.');
    assert.equal(await progressBar(page).getAttribute('aria-valuenow'), '100');
    const candidates = [
      { stepName: 'Requirements', taskName: 'Certification', dateLabel: 'Application Date', reviewMessage: /Sign, date, and accept the Employment Certification/, clear: validDay },
      { stepName: 'Drug policy', dateLabel: 'Date', reviewMessage: /Sign, date, and accept the Alcohol & Drug Testing agreement/, clear: validDay },
      { stepName: 'Optional self-ID', taskName: 'EEO survey', dateLabel: 'Date', reviewMessage: /Enter a valid date for EEO survey, or leave it blank/, clear: '' },
      { stepName: 'Optional self-ID', taskName: 'Veteran status', dateLabel: 'Date', reviewMessage: /Enter a valid date for Veteran status, or leave it blank/, clear: '' },
    ];
    const open = async candidate => {
      await step(page, candidate.stepName).click();
      if (candidate.taskName) await selectApplicationTask(page, candidate.taskName);
      return page.getByLabel(candidate.dateLabel, { exact: true });
    };
    for (const candidate of candidates) {
      const date = await open(candidate);
      await date.fill(fiveDigitDay);
      assert.equal(await date.inputValue(), fiveDigitDay, `The browser must preserve the invalid date for ${candidate.taskName || candidate.stepName}.`);
      await openReview(page);
      assert.equal(await submit(page).isDisabled(), true);
      await page.getByText(candidate.reviewMessage).waitFor();
      const current = await open(candidate);
      await current.fill(candidate.clear);
      if (candidate.stepName === 'Optional self-ID') {
        for (const task of ['EEO survey', 'Veteran status']) assert.equal(await inspectApplicationTask(page, task, 'aria-description'), null);
      }
      await openReview(page);
      assert.equal(await submit(page).isEnabled(), true);
      assert.equal(await step(page, 'Optional self-ID').getAttribute('aria-description'), null);
    }
    for (const optional of candidates.slice(2)) {
      const date = await open(optional);
      await date.fill(validDay);
      assert.equal(await inspectApplicationTask(page, optional.taskName, 'aria-description'), null, 'Valid optional input is not a required completion.');
    }
    await openReview(page);
    assert.equal(await submit(page).isEnabled(), true);
    assert.equal(await progressBar(page).getAttribute('aria-valuenow'), '100');
  });

  await scenario('fractional and negative draft positions recover to usable tasks', 390, async page => {
    await savedState(page, { stage: -2.5, tasks: { 1: -7, 2: 1.5 } });
    await page.getByRole('button', { name: 'Begin General Application', exact: true }).click();
    await heading(page, 'Resume').waitFor();
    assert.equal(await inspectApplicationTask(page, 'Resume', 'aria-current'), 'step');
    await next(page).click();
    await heading(page, 'Application Information').waitFor();
    await step(page, 'Experience').click();
    await heading(page, 'Employment History').waitFor();
    assert.equal(await inspectApplicationTask(page, 'Employment', 'aria-current'), 'step');
    await savedState(page, { stage: 3.75, tasks: { 3: -1 } });
    await heading(page, 'Professional References').waitFor();
    assert.equal(await inspectApplicationTask(page, 'References', 'aria-current'), 'step');
    await next(page).click();
    await heading(page, 'Medical Information & Authorization').waitFor();
    assert.equal(await inspectApplicationTask(page, 'Medical authorization', 'aria-current'), 'step');
  });

  await scenario('a job posting and older draft both select the canonical office', 1440, async page => {
    const path = '/apply/job-2025-04';
    await page.goto(base + path);
    await page.getByRole('button', { name: 'Begin Application', exact: true }).click();
    await next(page).click();
    await heading(page, 'Application Information').waitFor();
    await office(page).getByText('Oʻahu — Waipahu, HI', { exact: true }).waitFor();
    await office(page).click();
    assert.equal(await page.getByRole('option', { name: 'Oʻahu — Waipahu, HI', exact: true }).getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Escape');
    await savedState(page, { path, stage: 1, tasks: { 1: 1 }, data: { preferredLocation: ' Waipahu, HI ' } });
    await heading(page, 'Application Information').waitFor();
    await office(page).getByText('Oʻahu — Waipahu, HI', { exact: true }).waitFor();
  });

  for (const width of [1440, 390]) {
    await scenario('grouped tasks open on demand and support keyboard, tap, and dismissal', width, async page => {
      await savedState(page, { stage: 1, tasks: { 1: 0 } });
      await heading(page, 'Resume').waitFor();
      const trigger = applicationTaskTrigger(page);
      const menu = page.getByRole('menu');
      const resume = menu.getByRole('menuitem', { name: 'Resume', exact: true });
      const personal = menu.getByRole('menuitem', { name: 'Personal information', exact: true });
      await trigger.waitFor();
      assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
      assert.equal(await resume.count(), 0, 'Collapsed tasks must not add tab stops or a second row of buttons.');
      await trigger.press('ArrowDown');
      await menu.waitFor();
      assert.equal(await resume.getAttribute('aria-current'), 'step');
      await page.getByRole('menuitem', { name: 'Resume', exact: true }).and(page.locator(':focus')).waitFor();
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
      await trigger.and(page.locator(':focus')).waitFor();
      await trigger.press('Enter');
      await menu.waitFor();
      await page.keyboard.press('End');
      assert.equal(await personal.evaluate(item => item === document.activeElement), true);
      await page.keyboard.press('Enter');
      await heading(page, 'General Information').waitFor();
      await menu.waitFor({ state: 'hidden' });
      const section = page.getByRole('region', { name: 'Current application section', exact: true });
      assert.equal(await section.evaluate(node => node === document.activeElement), true, 'Selecting a task should focus the new section.');
      if (width < 500) await trigger.tap();
      else await trigger.click();
      await personal.waitFor();
      assert.equal(await personal.getAttribute('aria-current'), 'step');
      const bounds = await menu.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
      await heading(page, 'General Information').click();
      await menu.waitFor({ state: 'hidden' });
    });
  }

  console.log('Progress, application dates, draft recovery, and office selection passed. No applications or emails sent.');
} finally {
  await browser?.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
