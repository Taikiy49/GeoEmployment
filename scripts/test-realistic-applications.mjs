import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PDFDocument } from 'pdf-lib';

// This runner has no live target or credentials: Chromium reaches only the
// loopback server created here, and outbound mail is captured in memory.
const fixtures = [
  {
    slug: 'desktop-general', firstName: 'TEST Malia', lastName: 'Keawe', initials: 'MK',
    email: 'malia.keawe@example.invalid', city: 'Waiʻanae', state: 'HI', zip: '96792',
    office: 'Oʻahu — Waipahu, HI', position: 'Junior Materials Technician',
    company: 'Synthetic Leeward Materials', jobTitle: 'Materials Technician',
    university: 'Synthetic Pacific College', degree: 'B.S.', study: 'Civil Engineering',
    educationLevel: 'Bachelor’s degree', phone: '808-555-0101', selfIdentify: true,
    viewport: { width: 1440, height: 1000 }, autofill: true,
  },
  {
    slug: 'mobile-requisition', firstName: 'TEST Avery', lastName: "O'Neil", initials: 'AO',
    email: 'avery.oneil@example.invalid', city: 'Oakland', state: 'CA', zip: '94612',
    office: 'Oakland — Oakland, CA', position: 'Staff Engineer', requisitionId: 'job-2025-04',
    company: 'Synthetic Bay Surveying', jobTitle: 'Engineering Assistant',
    university: 'Synthetic Bay Institute', degree: 'M.S.', study: 'Geotechnical Engineering',
    educationLevel: 'Master’s degree', phone: '510-555-0102', selfIdentify: false,
    viewport: { width: 390, height: 844 },
  },
];

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Pacific/Honolulu', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const dataDirectory = await mkdtemp(join(tmpdir(), 'geolabs-realistic-applications-'));
await mkdir('tmp', { recursive: true });
const evidence = await mkdtemp(join(process.cwd(), 'tmp', 'realistic-applications-'));
console.log(`Saving synthetic browser captures and application packages in ${evidence}`);
process.env.APPLICATION_DATA_DIR = dataDirectory;
process.env.PDF_TMP_DIR = dataDirectory;
process.env.LIBREOFFICE_BIN ||= process.platform === 'darwin'
  ? 'soffice' : '/usr/bin/libreoffice';
process.env.HR_APPLICATION_EMAIL = 'hr-fixture@example.invalid';
process.env.RESEND_API_KEY = 'isolated-test-not-a-credential';
process.env.ANTHROPIC_API_KEY = 'isolated-test-not-a-credential';
delete process.env.CLAUDE_RESUME_MODEL;

const messages = [];
let parseRequests = 0;
let base;
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(String(input));
  if (base && url.origin === base) return fetchOriginal(input, options);
  assert.equal(url.href, 'https://api.anthropic.com/v1/messages', 'The test must never make external requests.');
  assert.equal(options.headers['x-api-key'], 'isolated-test-not-a-credential');
  assert.equal(options.method, 'POST');
  const request = JSON.parse(options.body);
  assert.equal(request.model, 'claude-haiku-5-5');
  assert.match(JSON.stringify(request.messages), /TEST Malia Keawe/);
  parseRequests += 1;
  const fixture = fixtures[0];
  const data = { firstName: fixture.firstName, lastName: fixture.lastName, email: fixture.email, city: fixture.city, state: 'Hawaiʻi', zip: fixture.zip };
  return Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ data }) }] });
};

const nav = page => page.locator('.application-navigation:visible');
const next = page => nav(page).getByRole('button', { name: 'Continue', exact: true }).click();
const pdfField = (page, key) => page.locator(`[data-document-field="${key}"] input`);
const escapePattern = value => value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
const fill = async (section, fields) => {
  for (const [label, value] of Object.entries(fields)) {
    await section.getByLabel(new RegExp(`^${escapePattern(label)}\\s*\\*?$`, 'i')).fill(value);
  }
};
const select = async (page, name, option) => {
  const control = page.getByRole('combobox', { name, exact: true });
  await control.click();
  await page.getByRole('option', { name: option, exact: true }).click();
};
const setEmploymentMonth = async (page, employer, name, year, month) => {
  await employer.getByRole('button', { name, exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Choose month and year', exact: true });
  await picker.getByRole('textbox', { name: 'Year', exact: true }).fill(String(year));
  await picker.getByRole('button', { name: month, exact: true }).click();
  await picker.waitFor({ state: 'hidden' });
};
const expectPaper = async (page, pages = 1) => {
  await page.waitForFunction(count => {
    const canvases = [...document.querySelectorAll('.document-paper-page canvas')];
    return canvases.length === count && canvases.every(canvas => canvas.dataset.rendered === 'true');
  }, pages);
};
const checkPage = async (page, heading) => {
  await page.getByRole('heading', { name: heading, exact: typeof heading === 'string' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, `Viewport overflow at ${heading}`);
};
const waitRecord = async id => {
  const entries = JSON.parse(await readFile(join(dataDirectory, 'applications.json'), 'utf8'));
  return entries.find(application => application.id === id);
};

let browser;
let server;
try {
  const { createPortalServer } = await import('../server/ec2-server.js');
  const { createSubmissionHandler } = await import('../api/submit-application.js');
  const { extractPageTexts } = await import('../api/split-compliance-pdfs.js');
  server = createPortalServer({
    submit: createSubmissionHandler({ deliver: async message => {
      assert.ok(message.to.every(value => value.endsWith('@example.invalid')));
      messages.push(message);
      return { id: `capture-${messages.length}`, provider: 'captured-mail' };
    } }),
    sendContinueEmail: async () => { throw new Error('No continue emails are expected in this test.'); },
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://portal.localhost:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const results = [];
  for (const fixture of fixtures) {
    console.log(`Filling ${fixture.slug}`);
    const folder = join(evidence, fixture.slug);
    await mkdir(folder);
    const context = await browser.newContext({
      viewport: fixture.viewport, hasTouch: fixture.viewport.width < 600, timezoneId: 'Pacific/Honolulu', reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    const posted = [];
    const name = `${fixture.firstName} ${fixture.lastName}`;
    const resume = {
      name: `${fixture.slug}-TEST-Resume.txt`, mimeType: 'text/plain',
      buffer: Buffer.from(`${name}\n${fixture.email}\n${fixture.city}, ${fixture.state} ${fixture.zip}\n\n${fixture.jobTitle}\n${fixture.company}\nRecorded sample measurements.\n\n${fixture.degree} in ${fixture.study}\n${fixture.university}\n\nFictional résumé for testing only.`),
    };
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== base) return route.abort('blockedbyclient');
      if (['GET', 'HEAD'].includes(request.method())) return route.continue();
      if (request.method() === 'POST' && url.pathname === '/api/parse-resume' && fixture.autofill) return route.continue();
      if (request.method() === 'POST' && url.pathname === '/api/submit-application' && posted.length === 0) {
        posted.push(request.postDataJSON());
        return route.continue();
      }
      return route.abort('blockedbyclient');
    });
    try {
      await page.goto(base);
      const link = fixture.requisitionId
        ? page.getByRole('link').filter({ has: page.getByRole('heading', { name: fixture.position, exact: true }) })
        : page.getByRole('link', { name: 'General Application', exact: true });
      await link.click();
      await page.getByRole('button', { name: fixture.requisitionId ? 'Begin Application' : 'Begin General Application', exact: true }).click();
      await checkPage(page, 'Resume');
      const picker = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Choose resume file', exact: true }).click({ position: { x: 10, y: 10 } });
      await (await picker).setFiles(resume);
      await page.getByText('Resume attached and ready to send with your application.', { exact: true }).waitFor();
      if (fixture.autofill) {
        await page.getByRole('button', { name: 'Autofill from this resume', exact: true }).click();
        await page.getByText('Resume details are ready', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Apply resume details', exact: true }).click();
        await page.getByText('Resume details added', { exact: true }).waitFor();
      }
      await next(page);
      await checkPage(page, 'Application Information');
      await fill(page, {
        'Date of Application': today, 'Position Applied For': fixture.position,
        'Referred By': 'Synthetic workflow test', 'Available Start Date': today, "Driver's License": `${fixture.state}, Class C (synthetic)`,
      });
      await select(page, 'Preferred Office Location', fixture.office);
      await next(page);
      await checkPage(page, 'General Information');
      if (fixture.autofill) {
        assert.equal(await page.getByRole('combobox', { name: 'State', exact: true }).textContent(), fixture.state);
        assert.equal(await page.getByLabel(/City/).inputValue(), fixture.city);
        assert.equal(await page.getByLabel(/First Name/).inputValue(), fixture.firstName);
      }
      await fill(page, {
        'First Name': fixture.firstName, 'Middle Name': 'J.', 'Last Name': fixture.lastName,
        'Street Address': '123 Synthetic Street, Unit 5', City: fixture.city, 'ZIP Code': fixture.zip,
        'Email Address': fixture.email, 'Home Phone': fixture.phone, 'Cell Phone': fixture.phone,
      });
      if (!fixture.autofill) await select(page, 'State', fixture.state);
      await page.reload();
      await checkPage(page, 'General Information');
      assert.equal(await page.getByLabel(/Email Address/).inputValue(), fixture.email, 'Draft must survive reload.');
      await next(page);
      await checkPage(page, 'Employment History');
      for (let index = 1; index <= 3; index++) {
        const group = page.getByRole('group', { name: `Employer ${index} of 3` });
        await fill(group, {
          'Company Name': `${fixture.company} ${index}`, 'Company Address': `10 Test Way, ${fixture.city}, ${fixture.state}`,
          Phone: fixture.phone, 'Position / Title': fixture.jobTitle,
          'Primary Duties / Responsibilities': 'Recorded field observations.\nReviewed sample results and prepared project logs.',
          'Reason for Leaving': index === 1 ? 'Current role' : 'Career advancement', 'Supervisor Name / Title': 'Test Supervisor, Project Lead',
        });
        await setEmploymentMonth(page, group, 'Date Employed From', 2023 - index, 'January');
        if (index !== 1) await setEmploymentMonth(page, group, 'Date Employed To', 2023 - index, 'December');
      }
      await next(page);
      await checkPage(page, 'Education History');
      assert.equal(await page.getByLabel(/year[s]? completed|graduation year/i).count(), 0);
      await select(page, 'Highest Level of Education Completed', fixture.educationLevel);
      if (fixture.selfIdentify) await page.getByRole('button', { name: 'Add education', exact: true }).click();
      for (let index = 1; index <= (fixture.selfIdentify ? 3 : 2); index++) {
        await fill(page.getByRole('group', { name: `Education ${index}` }), {
          'Institution Name': `${fixture.university} ${index}`, 'City / State or Country': `${fixture.city}, ${fixture.state}`,
          'Degree / Diploma': index === 1 ? fixture.degree : 'Certificate',
          'Field of Study': fixture.study,
        });
      }
      await fill(page, { 'Additional Education': 'Synthetic continuing education — project documentation' });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ path: join(folder, 'education.png'), fullPage: true, animations: 'disabled' });
      await next(page);
      await checkPage(page, 'Professional Skills');
      await fill(page, {
        'Years of Relevant Experience': '3', 'Primary Areas of Focus': fixture.study,
        'Technical Skills & Field / Lab Tools': 'Sample collection, laboratory testing',
        'Certifications & Licenses': 'Field Safety Training (synthetic)',
        'Field / Lab Experience': 'Field measurements, test preparation, and lab reporting',
        'Computer / Software Proficiency': 'Microsoft Excel, ArcGIS Pro',
        'Communication & Team Skills': 'Report writing, team coordination',
        'Additional Skills Summary': 'Technical illustration',
      });
      await next(page);
      await checkPage(page, 'Professional References');
      for (let index = 1; index <= 3; index++) {
        await fill(page.getByRole('group', { name: `Reference ${index}` }), {
          'Full Name': `Synthetic Reference ${index}`, Title: 'Project Lead', 'Company / Organization': 'Fictional Consulting', 'Phone Number': fixture.phone,
        });
      }
      await fill(page, { "Applicant's Initials": fixture.initials });
      await next(page);
      await checkPage(page, 'Medical Information & Authorization');
      await expectPaper(page);
      await pdfField(page, 'medInitials').fill(fixture.initials);
      const functions = page.getByRole('combobox', { name: /^Are you able to perform the essential functions/ });
      await functions.selectOption(fixture.selfIdentify ? 'Yes' : 'No');
      await next(page);
      await checkPage(page, 'Professional Affiliations');
      const affiliation = 'Synthetic Engineering Society';
      await fill(page, { 'Professional Affiliations, Licenses & Memberships': affiliation });
      await next(page);
      await checkPage(page, 'Employment Certification & Disclosures');
      await expectPaper(page);
      await pdfField(page, 'fcrInitials').fill(fixture.initials);
      const know = page.locator('[data-document-field="knowEmployee"]').locator('input, select');
      if (await know.evaluate(control => control.tagName) === 'SELECT') await know.selectOption({ label: 'Yes' });
      else await know.fill('Yes');
      await pdfField(page, 'knowEmployeeName').fill('Fictional Staff Member');
      await pdfField(page, 'certificationAgreed').check();
      await pdfField(page, 'certificationSignature').fill(name);
      await pdfField(page, 'certificationDate').fill(today);
      await next(page);
      await checkPage(page, /Agreement to Comply/);
      await expectPaper(page);
      await pdfField(page, 'drugTestAgreed').check();
      await pdfField(page, 'drugTestSignature').fill(name);
      await pdfField(page, 'drugTestDate').fill(today);
      await next(page);
      await checkPage(page, 'EEO Voluntary Self-Identification Survey');
      await expectPaper(page);
      await pdfField(page, 'eeoName').fill(name);
      await pdfField(page, 'eeoDate').fill(today);
      if (fixture.selfIdentify) await page.getByRole('radio', { name: 'Female', exact: true }).locator('..').click();
      await page.getByRole('radio', { name: fixture.selfIdentify ? 'Asian (not Hispanic or Latino)' : 'I do not wish to disclose.', exact: true }).locator('..').click();
      await next(page);
      await checkPage(page, /Affirmative Action/);
      await expectPaper(page, 2);
      await page.getByRole('radio', { name: fixture.selfIdentify ? 'I am not a protected veteran' : 'I do not wish to self-identify', exact: true }).locator('..').click();
      await pdfField(page, 'vetSignature').fill(name);
      await pdfField(page, 'vetDate').fill(today);
      await next(page);
      await checkPage(page, 'Review & Submit');
      await page.getByRole('button', { name: 'Edit Personal Information', exact: true }).click();
      await fill(page, { 'Cell Phone': fixture.phone.replace(/.$/, '9') });
      await page.getByRole('button', { name: 'Return to final review', exact: true }).click();
      await checkPage(page, 'Review & Submit');
      await page.screenshot({ path: join(folder, 'before-submit.png'), fullPage: true, animations: 'disabled' });

      const submit = nav(page).getByRole('button', { name: 'Submit Application', exact: true });
      assert.equal(await submit.isEnabled(), true);
      const response = page.waitForResponse(candidate => candidate.url() === `${base}/api/submit-application` && candidate.request().method() === 'POST', { timeout: 180000 });
      const startMessage = messages.length;
      await submit.click();
      const reply = await response;
      const result = await reply.json();
      assert.equal(reply.status(), 200, JSON.stringify(result));
      assert.equal(result.ok, true);
      assert.equal(result.confirmationSent, true);
      await page.getByText(result.applicationId, { exact: true }).waitFor();
      await page.screenshot({ path: join(folder, 'confirmation.png'), animations: 'disabled' });
      assert.equal(posted.length, 1);
      assert.equal(posted[0].applicationData.cell, fixture.phone.replace(/.$/, '9'), 'Review edit should be included in the submitted application.');
      assert.equal(posted[0].resumeAttachment.content, resume.buffer.toString('base64'), 'Original attachment bytes must survive draft reload and submission.');
      assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('geolabs_application_'))), false, 'Submitting must clear this isolated browser draft.');
      const stored = await waitRecord(result.applicationId);
      assert.equal(stored.deliveryStatus, 'delivered');
      assert.equal(stored.requisitionId, fixture.requisitionId || null);
      assert.equal(stored.firstName, fixture.firstName);
      assert.equal(stored.applicationData.affiliations, affiliation);
      assert.equal(stored.applicationData.canPerformDuties, fixture.selfIdentify ? 'Yes' : 'No');
      assert.equal(stored.applicationData.employment.filter(job => job.company).length, 3);
      assert.deepEqual(stored.applicationData.employment.map(job => [job.dateFrom, job.dateTo]), [
        ['2022-01', ''], ['2021-01', '2021-12'], ['2020-01', '2020-12'],
      ], 'Month picker must preserve the ISO month format and the blank end date for the current role.');
      assert.equal(stored.applicationData.education.filter(entry => entry.institution).length, fixture.selfIdentify ? 3 : 2);
      for (const entries of [posted[0].applicationData.education, stored.applicationData.education]) {
        assert.ok(entries.every(entry => Object.keys(entry).every(key => ['institution', 'location', 'degree', 'field'].includes(key))));
      }
      assert.equal(stored.applicationData.references.filter(item => item.name).length, 3);
      assert.equal(stored.eeoData.gender, fixture.selfIdentify ? 'Female' : '');
      assert.equal(stored.eeoData.race, fixture.selfIdentify ? 'Asian (not Hispanic or Latino)' : 'I do not wish to disclose.');
      assert.equal(stored.eeoData.veteranStatus, fixture.selfIdentify ? 'notProtected' : 'noAnswer');
      const [hr, applicant] = messages.slice(startMessage);
      assert.equal(messages.length, startMessage + 2);
      assert.deepEqual(hr.to, ['hr-fixture@example.invalid']);
      assert.deepEqual(applicant.to, [fixture.email]);
      assert.equal(applicant.attachments.length, 1, 'The receipt must only include the logo, not restricted documents.');
      assert.match(hr.subject, new RegExp(escapePattern(name)));
      assert.match(hr.html, new RegExp(affiliation));
      assert.equal(hr.attachments.length, 7, 'The HR package must include the logo, all five PDFs, and the original résumé.');
      assert.equal(hr.attachments.find(file => file.filename === resume.name).content, resume.buffer.toString('base64'));
      assert.deepEqual(await readFile(join(dataDirectory, 'resumes', stored.resumeStoredFilename)), resume.buffer);
      assert.deepEqual(stored.documents.map(file => file.key), ['complete-application', 'application-agreements', 'alcohol-drug-agreement', 'eeo-survey', 'veteran-status']);
      assert.deepEqual(stored.documents.filter(file => file.restricted).map(file => file.key), ['eeo-survey', 'veteran-status']);
      const documents = {};
      for (const file of stored.documents) {
        const bytes = await readFile(join(dataDirectory, 'application-documents', file.storedFilename));
        assert.equal(hr.attachments.find(item => item.filename === file.filename).content, bytes.toString('base64'));
        const pages = (await PDFDocument.load(bytes)).getPageCount();
        if (file.key !== 'complete-application') assert.equal(pages, file.key === 'veteran-status' ? 2 : 1);
        const contents = (await extractPageTexts(bytes)).join(' ');
        assert.match(contents, new RegExp(escapePattern(name.toLowerCase())), file.key);
        assert.doesNotMatch(contents, /voluntary self-identification of disability/);
        if (file.key === 'complete-application') {
          assert.match(contents, new RegExp(escapePattern(fixture.company.toLowerCase())));
          assert.match(contents, new RegExp(escapePattern(fixture.university.toLowerCase())));
          assert.doesNotMatch(contents, /years? completed|graduation year/i);
        }
        await writeFile(join(folder, file.filename), bytes);
        documents[file.key] = { filename: file.filename, pages };
      }
      await writeFile(join(folder, resume.name), resume.buffer);
      await writeFile(join(folder, 'captured-hr-email.html'), hr.html);
      await writeFile(join(folder, 'captured-applicant-email.html'), applicant.html);
      assert.deepEqual(errors, []);
      results.push({ slug: fixture.slug, applicationId: result.applicationId, name, requisitionId: fixture.requisitionId || null, documents });
      console.log(`PASS ${fixture.slug}: application persisted, five real PDFs match mock HR attachments, résumé matches byte-for-byte, applicant confirmation is separate.`);
    } catch (error) {
      await page.screenshot({ path: join(folder, 'failure.png'), animations: 'disabled' }).catch(() => {});
      throw error;
    } finally {
      await context.close();
    }
  }
  assert.equal(parseRequests, 1);
  assert.equal(new Set(results.map(result => result.applicationId)).size, 2);
  assert.equal(JSON.parse(await readFile(join(dataDirectory, 'applications.json'), 'utf8')).length, 2);
  await writeFile(join(evidence, 'results.json'), JSON.stringify({ results, capturedEmails: messages.length, sentEmails: 0 }, null, 2));
  console.log('PASS: two independent browser submissions, one mocked autofill, two devices, four captured emails. No live requests or mail delivery.');
} finally {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  globalThis.fetch = fetchOriginal;
  await rm(dataDirectory, { recursive: true, force: true });
}
