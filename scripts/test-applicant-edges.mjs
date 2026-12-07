import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { selectApplicationTask } from './application-navigation-test-helpers.mjs';
import { MAX_RESUME_BYTES } from '../src/lib/resumeLimits.js';

// Serve the production bundle with the real draft endpoints. Only synthetic
// résumés are attached, model responses are mocked, and no external mail is sent.
const tempData = await mkdtemp(join(tmpdir(), 'geolabs-applicant-edges-'));
process.env.APPLICATION_DATA_DIR = tempData;
const { createPortalServer } = await import('../server/ec2-server.js');
const privateLinks = [];
const server = createPortalServer({
  submit: () => { throw new Error('This suite must not send applications'); },
  sendContinueEmail: async ({ link }) => { privateLinks.push(link); },
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
process.env.PUBLIC_SITE_URL = baseUrl;

let browser;
const failures = [];
const navigation = page => page.getByRole('navigation', { name: 'Application progress', exact: true });
const navigate = (page, name) => navigation(page).getByRole('button', { name }).click();
const continueButton = page => page.getByRole('button', { name: 'Continue', exact: true });
const chooseButton = page => page.getByRole('button', { name: /^(Choose resume file|Choose a different resume)$/ });
const removeButton = page => page.getByRole('button', { name: 'Remove resume', exact: true });
const attachSuccess = page => page.getByText(/Resume attached and ready to send with your application/);
const textFile = (name, data) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(data) });
const education = page => page.getByRole('group', { name: /^Education \d+$/ });
const educationEntry = (page, index) => page.getByRole('group', { name: `Education ${index}`, exact: true });

async function makeContext(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 500, reducedMotion: 'reduce' });
  context.setDefaultTimeout(8_000);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseUrl) return route.abort();
    const path = url.pathname;
    if (['GET', 'HEAD'].includes(route.request().method()) || path.startsWith('/api/application-drafts')) {
      return route.continue();
    }
    return route.abort();
  });
  return context;
}

async function scenario(label, width, test) {
  const context = await makeContext(width);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  try {
    await page.goto(`${baseUrl}/apply`);
    await page.getByRole('button', { name: /begin general application/i }).click();
    await test(page);
    assert.deepEqual(pageErrors, [], 'No unexpected browser exceptions.');
    console.log(`PASS ${width}px: ${label}`);
  } catch (error) {
    failures.push(label);
    console.error(`FAIL ${width}px: ${label}\n${error.stack || error}`);
  } finally {
    await context.close();
  }
}

async function chooseFile(page, file, byKeyboard = false) {
  const picker = page.waitForEvent('filechooser');
  if (byKeyboard) {
    await chooseButton(page).press('Enter');
  } else {
    await chooseButton(page).click({ position: { x: 8, y: 8 } });
  }
  await (await picker).setFiles(file);
}

async function dropFile(page, name, body, type = 'text/plain') {
  const transfer = await page.evaluateHandle(({ name, body, type }) => {
    const result = new DataTransfer();
    result.items.add(new File([body], name, { type }));
    return result;
  }, { name, body, type });
  try {
    await chooseButton(page).dispatchEvent('dragover', { dataTransfer: transfer });
    await chooseButton(page).dispatchEvent('drop', { dataTransfer: transfer });
  } finally {
    await transfer.dispose();
  }
}

function autosaveResponse(page) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api/application-drafts'
    && response.request().method() === 'PUT' && response.ok());
}

async function readPrivateDraft() {
  const response = await fetch(`${baseUrl}/api/application-drafts/resume?token=${encodeURIComponent(new URL(privateLinks.at(-1)).searchParams.get('resume'))}`);
  assert.equal(response.status, 200);
  return (await response.json()).draft;
}

try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });

  for (const width of [1440, 390]) {
    await scenario('application date calendar keeps typing, keyboard focus, clearing, and saved dates in sync', width, async page => {
      await selectApplicationTask(page, 'Position');
      const dateInput = page.getByLabel(/^Date of Application/);
      const trigger = page.getByRole('button', { name: 'Choose date for Date of Application', exact: true });
      const calendar = page.getByRole('dialog', { name: 'Choose date', exact: true });
      const open = async () => {
        if (width < 500) await trigger.tap();
        else await trigger.press('Enter');
        await calendar.waitFor();
        const bounds = await calendar.boundingBox();
        assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1, 'Date calendar must stay within the screen width.');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      };
      const day = number => calendar.locator('button[name="day"]').filter({ hasText: new RegExp(`^\\s*${number}\\s*$`) });
      const previous = calendar.getByRole('button', { name: /previous month/i });
      const clear = calendar.getByRole('button', { name: 'Clear date', exact: true });

      await dateInput.fill('2024-01-15');
      await open();
      await previous.click();
      await previous.press('Escape');
      await calendar.waitFor({ state: 'hidden' });
      await trigger.and(page.locator(':focus')).waitFor();
      assert.equal(await dateInput.inputValue(), '2024-01-15', 'Dismissing an explored month must not change the date.');

      await open();
      assert.equal(await day(15).getAttribute('aria-selected'), 'true', 'Opening the calendar shows the typed date as selected.');
      await previous.click();
      if (width < 500) await day(21).tap();
      else await day(21).press('Enter');
      await calendar.waitFor({ state: 'hidden' });
      await trigger.and(page.locator(':focus')).waitFor();
      assert.equal(await dateInput.inputValue(), '2023-12-21', 'Choosing a day in the previous calendar year should store the correct date.');
      await page.reload();
      assert.equal(await dateInput.inputValue(), '2023-12-21', 'The calendar selection must survive draft reload.');
      await open();
      await clear.click();
      await calendar.waitFor({ state: 'hidden' });
      assert.equal(await dateInput.inputValue(), '', 'Clearing the calendar should clear the date input.');
    });

    await scenario('employment month picker fits, preserves dates, and clears a current role end date', width, async page => {
      await navigate(page, 'Experience');
      const employer = page.getByRole('group', { name: 'Employer 1 of 3', exact: true });
      const start = employer.getByRole('button', { name: 'Date Employed From', exact: true });
      const end = employer.getByRole('button', { name: 'Date Employed To', exact: true });
      const picker = page.getByRole('dialog', { name: 'Choose month and year', exact: true });
      const year = picker.getByRole('textbox', { name: 'Year', exact: true });
      const month = name => picker.getByRole('button', { name, exact: true });
      const open = async trigger => {
        if (width < 500) await trigger.tap();
        else await trigger.press('Enter');
        await picker.waitFor();
        const bounds = await picker.boundingBox();
        assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1, 'Picker must stay within the viewport.');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      };
      const focusRestored = trigger => trigger.and(page.locator(':focus')).waitFor();
      const savedEmployment = () => page.evaluate(() => JSON.parse(localStorage.getItem('geolabs_application_general')).employment[0]);

      await open(start);
      await year.fill('202');
      assert.equal(await month('January').isEnabled(), false, 'A partial year must not be committed as a date.');
      await year.fill('2021');
      await picker.getByRole('button', { name: 'Previous year', exact: true }).click();
      assert.equal(await year.inputValue(), '2020');
      await picker.getByRole('button', { name: 'Next year', exact: true }).click();
      assert.equal(await year.inputValue(), '2021');
      if (width < 500) await month('January').tap();
      else await month('January').press('Enter');
      await picker.waitFor({ state: 'hidden' });
      await focusRestored(start);
      assert.equal((await savedEmployment()).dateFrom, '2021-01');

      await open(end);
      await year.fill('2022');
      await month('December').click();
      await picker.waitFor({ state: 'hidden' });
      assert.equal((await savedEmployment()).dateTo, '2022-12');

      await page.reload();
      await open(start);
      assert.equal(await year.inputValue(), '2021');
      assert.equal(await month('January').getAttribute('aria-pressed'), 'true', 'Reopening a saved date must highlight its month.');
      await year.fill('1999');
      await year.press('Escape');
      await picker.waitFor({ state: 'hidden' });
      await focusRestored(start);
      assert.equal((await savedEmployment()).dateFrom, '2021-01', 'Escape must not save an uncommitted year.');
      await open(end);
      assert.equal(await year.inputValue(), '2022');
      await picker.getByRole('button', { name: 'Clear date', exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
      assert.equal((await savedEmployment()).dateTo, '');
      await page.reload();
      await open(end);
      assert.equal(await picker.getByRole('button', { name: 'Clear date', exact: true }).count(), 0);
    });
  }

  await scenario('keyboard file picker, size boundary, unsupported drop, and attachment recovery', 1440, async page => {
    await chooseFile(page, { name: 'Exactly-2-MiB.txt', mimeType: 'text/plain', buffer: Buffer.alloc(MAX_RESUME_BYTES, 0x41) }, true);
    await attachSuccess(page).waitFor();
    await chooseFile(page, { name: 'Too-large.txt', mimeType: 'text/plain', buffer: Buffer.alloc(MAX_RESUME_BYTES + 1, 0x42) });
    await page.getByText(/must be 2 MB or smaller/).waitFor();
    await dropFile(page, 'Not-a-resume.png', 'not an actual image', 'image/png');
    await page.getByRole('alert').getByText(/Unsupported file type/).waitFor();
    await page.getByText('Exactly-2-MiB.txt', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Autofill from this resume' }).isEnabled(), true,
      'Rejecting an invalid replacement must not prevent using the current résumé.');
    await page.reload();
    await attachSuccess(page).waitFor();
    await page.getByText('Exactly-2-MiB.txt', { exact: true }).waitFor();
    await removeButton(page).click();
    await page.reload();
    await chooseButton(page).waitFor();
    assert.equal(await removeButton(page).count(), 0, 'A locally removed attachment must not reappear after refresh.');
  });

  await scenario('mobile layout remains usable with a long original résumé filename', 360, async page => {
    const longName = `Resume_${'VeryLongApplicantFilename'.repeat(7)}.txt`;
    await dropFile(page, longName, 'Synthetic resume for drop verification.');
    await attachSuccess(page).waitFor();
    await page.getByText(longName, { exact: true }).waitFor();
    await removeButton(page).scrollIntoViewIfNeeded();
    const box = await removeButton(page).boundingBox();
    const upload = await chooseButton(page).boundingBox();
    assert.ok(box.x >= upload.x && box.x + box.width <= upload.x + upload.width + 1, 'The remove control must stay inside the upload box with long filenames.');
    assert.ok(box.x >= 0 && box.x + box.width <= 360, 'The remove control must remain in the viewport.');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await removeButton(page).tap();
    await chooseButton(page).waitFor();
  });

  await scenario('empty files are rejected without pretending a résumé was attached', 390, async page => {
    await chooseFile(page, textFile('Empty-resume.txt', ''));
    await page.getByRole('alert').getByText(/file is empty/i).waitFor();
    assert.equal(await attachSuccess(page).count(), 0);
    assert.equal(await removeButton(page).count(), 0);
    await chooseFile(page, textFile('Working-resume.txt', 'A real synthetic file'));
    await attachSuccess(page).waitFor();
  });

  await scenario('replacing a résumé discards delayed autofill from the old attachment', 1440, async page => {
    const releaseOldRequest = Promise.withResolvers();
    const finished = Promise.withResolvers();
    await page.route('**/api/parse-resume', async route => {
      await releaseOldRequest.promise;
      try {
        await route.fulfill({ json: { ok: true, model: 'synthetic', data: { firstName: 'Old file' } } });
      } catch {
        // A compliant implementation may cancel the obsolete request.
      } finally {
        finished.resolve();
      }
    });
    try {
      await chooseFile(page, textFile('First.txt', 'First synthetic file'));
      const oldRequest = page.waitForRequest('**/api/parse-resume');
      await page.getByRole('button', { name: 'Autofill from this resume' }).click();
      assert.equal((await oldRequest).postDataJSON().resumeAttachment.filename, 'First.txt');
      await chooseFile(page, textFile('Second.txt', 'Second synthetic file'));
      await page.getByText('Second.txt', { exact: true }).waitFor();
      await attachSuccess(page).waitFor();
      releaseOldRequest.resolve();
      await finished.promise;
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.getByRole('button', { name: 'Apply resume details' }).count(), 0,
        'A preview extracted from the replaced file cannot be applied to the current résumé.');
      await page.getByRole('button', { name: 'Autofill from this resume' }).waitFor();
    } finally {
      releaseOldRequest.resolve();
    }
  });

  await scenario('autofill failure is announced, keeps the attachment, and can be retried', 390, async page => {
    let attempts = 0;
    await page.route('**/api/parse-resume', async route => {
      attempts += 1;
      await route.fulfill(attempts === 1 ? {
        status: 502,
        json: { error: 'Autofill is unavailable. You can enter your details manually.' },
      } : {
        json: { ok: true, model: 'synthetic', data: { firstName: 'Retried' } },
      });
    });
    await chooseFile(page, textFile('Retry.txt', 'Synthetic résumé for retry.'));
    await page.getByRole('button', { name: 'Autofill from this resume' }).press('Enter');
    await page.getByRole('alert').getByText(/Autofill is unavailable/).waitFor();
    await attachSuccess(page).waitFor();
    await page.getByText('Retry.txt', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Try again' }).press('Enter');
    await page.getByRole('button', { name: 'Apply resume details' }).press('Enter');
    await selectApplicationTask(page, 'Personal information');
    assert.equal(await page.getByLabel('First Name').inputValue(), 'Retried');
    assert.equal(attempts, 2);
  });

  await scenario('autofill preserves added education, manual spelling, and field edits across refresh', 390, async page => {
    await selectApplicationTask(page, 'Personal information');
    await page.getByLabel('First Name').fill('Mālia');
    await navigate(page, /Experience$/);
    await selectApplicationTask(page, 'Education');
    await page.getByRole('button', { name: 'Add education', exact: true }).click();
    await page.getByRole('button', { name: 'Add education', exact: true }).click();
    await page.getByRole('button', { name: 'Add education', exact: true }).click();
    for (let index = 1; index <= 5; index += 1) {
      await educationEntry(page, index).getByLabel('Institution Name').fill(`Synthetic school ${index}`);
    }
    await page.getByRole('button', { name: 'Remove education 3', exact: true }).click();
    assert.equal(await education(page).count(), 4);
    assert.equal(await educationEntry(page, 4).getByLabel('Institution Name').inputValue(), 'Synthetic school 5');
    await page.route('**/api/parse-resume', route => route.fulfill({
      json: { ok: true, model: 'synthetic', data: { firstName: 'Incorrect', lastName: 'Fixture',
        education: [{ institution: 'Synthetic school 5', degree: 'Certificate' }] } },
    }));
    await navigate(page, /Your details$/);
    await selectApplicationTask(page, 'Resume');
    await chooseFile(page, textFile('Educational history.txt', 'Synthetic education data.'));
    await page.getByRole('button', { name: 'Autofill from this resume' }).click();
    await page.getByRole('button', { name: 'Apply resume details' }).click();
    await selectApplicationTask(page, 'Personal information');
    assert.equal(await page.getByLabel('First Name').inputValue(), 'Mālia');
    assert.equal(await page.getByLabel('Last Name').inputValue(), 'Fixture');
    await navigate(page, /Experience$/);
    await selectApplicationTask(page, 'Education');
    assert.equal(await education(page).count(), 4, 'Autofill must not remove additional education entered by the applicant.');
    assert.equal(await educationEntry(page, 4).getByLabel('Degree / Diploma').inputValue(), 'Certificate');
    await page.reload();
    await educationEntry(page, 4).getByLabel('Institution Name').waitFor();
    assert.equal(await educationEntry(page, 4).getByLabel('Institution Name').inputValue(), 'Synthetic school 5');
  });

  await scenario('review jumps back to invalid email and preserves keyboard progress', 360, async page => {
    await selectApplicationTask(page, 'Personal information');
    await page.getByLabel('First Name').fill('Keyboard');
    await page.getByLabel('Email Address').fill('incomplete@');
    await navigation(page).getByRole('button', { name: /Review$/ }).press('Enter');
    await page.getByRole('heading', { name: /required items need your attention/ }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Submit Application', exact: true }).isDisabled(), true);
    await page.getByRole('button', { name: /Personal information.*Enter a complete email address/i }).press('Enter');
    await page.getByLabel('Email Address').fill('keyboard@example.com');
    await page.getByRole('button', { name: 'Return to final review' }).press('Enter');
    await page.getByRole('heading', { name: 'Review & Submit', exact: true }).waitFor();
    assert.equal(await page.getByText(/Enter a complete email address/).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Submit Application', exact: true }).isDisabled(), true, 'Other missing required fields still block submission.');
    await page.getByRole('button', { name: 'Edit Personal Information', exact: true }).press('Enter');
    assert.equal(await page.getByLabel('First Name').inputValue(), 'Keyboard');
    await continueButton(page).press('Enter');
    await page.getByRole('heading', { name: 'Employment History', exact: true }).waitFor();
  });

  await scenario('cross-device link remembers replacement bytes and never restores a removed résumé', 1440, async page => {
    await chooseFile(page, textFile('Resume.txt', 'Original bytes'));
    await attachSuccess(page).waitFor();
    await page.getByRole('button', { name: 'Continue on another device', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Email address').fill('resume-fixture@example.com');
    await dialog.getByRole('button', { name: 'Email my link' }).click();
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    const original = await readPrivateDraft();
    assert.equal(Buffer.from(original.resumeAttachment.content, 'base64').toString(), 'Original bytes');

    let saved = autosaveResponse(page);
    await chooseFile(page, textFile('Resume.txt', 'Replaced bytes'));
    await attachSuccess(page).waitFor();
    await saved;
    const replaced = await readPrivateDraft();

    saved = autosaveResponse(page);
    await removeButton(page).click();
    await saved;
    const removed = await readPrivateDraft();

    const secondDevice = await makeContext(390);
    try {
      const resumed = await secondDevice.newPage();
      await resumed.goto(privateLinks.at(-1));
      await chooseButton(resumed).waitFor();
      assert.equal(await removeButton(resumed).count(), 0, 'A removed résumé may not come back on a newly linked device.');
    } finally {
      await secondDevice.close();
    }
    assert.equal(removed.resumeAttachment, null, 'The secure draft must remove the uploaded bytes, not merely hide them locally.');
    assert.equal(Buffer.from(replaced.resumeAttachment.content, 'base64').toString(), 'Replaced bytes', 'Same-name and same-size files can contain different bytes.');
  });
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await rm(tempData, { recursive: true, force: true }); // only the mkdtemp test directory owned by this suite
}

assert.deepEqual(failures, [], 'Applicant edge regressions failed.');
console.log('Applicant edge regressions passed; no real submissions or email sent.');
