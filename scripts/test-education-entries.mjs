import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { selectApplicationTask } from './application-navigation-test-helpers.mjs';

const baseUrl = process.env.TEST_BASE_URL || 'http://127.0.0.1:4174';
const executablePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
page.setDefaultTimeout(8000);
const yearsLabel = /\byears? completed\b|graduation (?:date|year)/i;
const cards = page.getByRole('group', { name: /^Education \d+$/ });
const legacyEducation = [
  { institution: 'Example College', degree: 'B.S.', field: 'Geology', location: 'Honolulu, HI', yearCompleted: '1997' },
  { institution: 'Example High School', degree: 'High School Diploma', location: 'Kailua, HI', yearCompleted: '1993' },
  { yearCompleted: '1989' },
];
const validDay = '2026-12-08';
const savedApplication = {
  firstName: 'Education', lastName: 'TEST', email: 'education@example.invalid',
  address: '10 Synthetic Street', city: 'Waipahu', state: 'HI', zip: '96797', applicationDate: validDay,
  positionAppliedFor: 'General Application', preferredLocation: 'Waipahu, HI', highestEducationLevel: 'bachelor',
  certifyInitials: 'ET', medInitials: 'ET', fcrInitials: 'ET',
  certificationAgreed: true, certificationSignature: 'Education TEST', certificationDate: validDay,
  drugTestAgreed: true, drugTestSignature: 'Education TEST', drugTestDate: validDay,
  education: legacyEducation,
};
const posted = [];

try {
  // Assert the payload without writing an application or sending any mail.
  await page.route('**/api/submit-application', async route => {
    posted.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true, applicationId: 'EDUCATION-REGRESSION-TEST' } });
  });
  await page.goto(`${baseUrl}/apply`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: /begin (general )?application/i }).click();
  await page.getByRole('button', { name: /Experience/ }).click();
  await selectApplicationTask(page, 'Education');
  await page.getByText('Education History', { exact: true }).waitFor();

  assert.equal(await cards.count(), 2, 'Education should start with exactly two entries.');
  assert.equal(await page.getByLabel(yearsLabel).count(), 0, 'Blank education rows must not ask for years.');
  await page.getByRole('button', { name: 'Add education', exact: true }).click();
  assert.equal(await cards.count(), 3, 'Add education should create another entry.');
  assert.equal(await page.getByLabel(yearsLabel).count(), 0, 'New education rows must not ask for years.');
  await page.getByRole('button', { name: 'Remove education 3' }).click();
  assert.equal(await cards.count(), 2, 'An added education entry should be removable.');

  await page.evaluate(data => {
    localStorage.setItem('geolabs_application_general', JSON.stringify(data));
    localStorage.setItem('geolabs_application_general_step', '2');
    localStorage.setItem('geolabs_application_general_tasks', JSON.stringify({ 2: 1 }));
    localStorage.setItem('geolabs_application_general_flowVersion', 'simple-v3');
  }, savedApplication);
  await page.reload();
  await page.getByRole('heading', { name: 'Education History', exact: true }).waitFor();

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.getByLabel(yearsLabel).count(), 0, `No year fields at ${width}px.`);
    assert.equal(await cards.count(), 2, 'A legacy row containing only a year should be removed.');
    assert.equal(await cards.nth(0).getByLabel('Institution Name').inputValue(), 'Example College');
    assert.equal(await cards.nth(1).getByLabel('Degree / Diploma').inputValue(), 'High School Diploma');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, `Education must not overflow at ${width}px.`);
    const field = cards.nth(0).getByLabel('Field of Study');
    await field.focus();
    await page.keyboard.press('Tab');
    assert.equal(await cards.nth(1).getByLabel('Institution Name').evaluate(input => input === document.activeElement), true, 'Tab must skip directly to the next education entry.');
    if (process.env.EDUCATION_SCREENSHOT_DIR) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ fullPage: true, path: join(process.env.EDUCATION_SCREENSHOT_DIR, `education-${width}.png`) });
    }
  }

  await page.getByRole('navigation', { name: 'Application progress' }).getByRole('button', { name: /\bReview\b/ }).click();
  await page.getByRole('heading', { name: 'Review & Submit', exact: true }).waitFor();
  await page.getByText('Bachelor’s degree', { exact: true }).waitFor();
  await page.getByText('Example College, Honolulu, HI', { exact: true }).waitFor();
  await page.getByText('High School Diploma', { exact: true }).waitFor();
  assert.equal(await page.getByText(/1997|1993|1989|Education entry 3/).count(), 0, 'Review must not disclose legacy years or empty rows.');
  await page.getByRole('button', { name: 'Submit Application', exact: true }).click();
  await page.getByText('EDUCATION-REGRESSION-TEST', { exact: true }).waitFor();
  assert.equal(posted.length, 1, 'Only one mocked submission should occur.');
  assert.deepEqual(posted[0].applicationData.education.map(({ institution, degree }) => [institution, degree]), [
    ['Example College', 'B.S.'],
    ['Example High School', 'High School Diploma'],
  ]);
  assert.equal(posted[0].applicationData.education.some(row => Object.hasOwn(row, 'yearCompleted')), false);
  console.log('Education fields, responsive keyboard navigation, legacy draft review, and submission without graduation years passed (no mail sent).');
} finally {
  await browser.close();
}
