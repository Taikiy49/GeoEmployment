import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'geolabs-http-test-'));
process.env.APPLICATION_DATA_DIR = directory;
process.env.ADMIN_SESSION_SECRET = 'isolated-test-secret-not-for-production';
process.env.ADMIN_ALLOWED_EMAILS = 'lola@geolabs.net,tyamashita@geolabs.net';
process.env.HR_APPLICATION_EMAIL = 'employment@geolabs.net,tyamashita@geolabs.net';
process.env.RESEND_API_KEY = 'test-not-a-real-key';
process.env.MS_CLIENT_ID = 'test-client';
process.env.MS_CLIENT_SECRET = 'test-secret';
process.env.MS_TENANT_ID = 'test-tenant';
const { createPortalServer } = await import('../server/ec2-server.js');
const { createSubmissionHandler } = await import('../api/submit-application.js');
const { getApplication, getApplicationDocumentPath, getResumePath, updateApplication, upsertSubmittedApplication } = await import('../server/application-store.js');
const { normalizeSubmission } = await import('../server/submission-validation.js');
const sent = [];
const links = [];
let failHr = false;
let failConfirmation = false;
let failLink = false;
let uncertainDelivery = false;
let holdDelivery;
const submit = createSubmissionHandler({
  buildDocx: async () => Buffer.from('test docx'),
  convertPdf: async () => Buffer.from('%PDF-test package'),
  buildForms: async () => ['eeo-survey', 'veteran-status', 'alcohol-drug-agreement', 'application-agreements'].map(key => ({ key, label: key, filename: `${key}.pdf`, content: Buffer.from(`%PDF-${key}`), type: 'application/pdf', restricted: ['eeo-survey', 'veteran-status'].includes(key) })),
  deliver: async payload => {
    const isHr = payload.to.includes('employment@geolabs.net');
    if (isHr) {
      const records = JSON.parse(await readFile(join(directory, 'applications.json'), 'utf8'));
      assert.equal(records.at(-1).documents.length, 5, 'All PDFs must be persisted before mail delivery begins.');
      if (holdDelivery) await holdDelivery;
    }
    if ((isHr && failHr) || (!isHr && failConfirmation)) throw new Error('Simulated mail outage');
    if (isHr && uncertainDelivery) throw Object.assign(new Error('Simulated unresolved delivery'), { deliveryUncertain: true });
    sent.push(payload);
    return { id: `test-message-${sent.length}`, provider: 'test' };
  },
});
const submitWithReceiptTest = async (req, res) => {
  if (req.body.id === 'http-receipt-failure') req.saveDeliveryReceipt = async () => { throw new Error('Simulated receipt disk failure'); };
  return submit(req, res);
};
const server = createPortalServer({ submit: submitWithReceiptTest, sendContinueEmail: async payload => {
  if (failLink) throw new Error('Simulated link email outage');
  links.push(payload);
} });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const tokenFor = fields => {
  const payload = Buffer.from(JSON.stringify({ email: 'lola@geolabs.net', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600, ...fields })).toString('base64url');
  return `${payload}.${createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(payload).digest('base64url')}`;
};
const cookie = `geolabs_admin_session=${tokenFor({})}`;
let checks = 0;
const request = async (path, { method = 'GET', body, auth = false, headers = {}, status = 200 } = {}) => {
  const response = await fetch(`${base}${path}`, { method, redirect: 'manual', headers: { ...(auth ? { Cookie: cookie } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  assert.equal(response.status, status, `${method} ${path}: ${await response.clone().text()}`);
  checks += 1;
  return response;
};
const data = {
  applicationDate: '2026-09-13',
  firstName: 'Integration', lastName: 'TEST', email: 'applicant@example.com', address: '123 Test Street', city: 'Waipahu', state: 'HI', zip: '96797',
  positionAppliedFor: 'General Application', preferredLocation: 'Waipahu, HI', highestEducationLevel: 'high_school',
  certifyInitials: 'IT', medInitials: 'IT', fcrInitials: 'IT',
  certificationAgreed: true, certificationSignature: 'Integration TEST', certificationDate: '2026-09-13',
  drugTestAgreed: true, drugTestSignature: 'Integration TEST', drugTestDate: '2026-09-13',
  employment: [{ company: 'Test Employer', duties: 'Full responsibilities retained. '.repeat(200) }], education: [], references: [],
};
const application = id => ({ id, firstName: data.firstName, lastName: data.lastName, email: data.email, applicationData: { ...data }, eeoData: { gender: 'noAnswer', race: 'noAnswer', veteranStatus: 'noAnswer' }, resumeAttachment: { filename: 'resume.pdf', type: 'application/pdf', content: Buffer.from('%PDF-test resume').toString('base64') } });
try {
  for (const path of ['/api/admin/applications', '/api/admin/applications/unknown/resume', '/api/admin/jobs']) await request(path, { status: 401 });
  await request('/admin', { status: 302 });
  await request('/auth/session', { headers: { Cookie: 'geolabs_admin_session=%E0%A4%A' } });
  for (const fields of [{ email: 'outsider@example.com' }, { exp: 0 }, { exp: null }, { role: 'user' }]) {
    await request('/api/admin/applications', { headers: { Cookie: `geolabs_admin_session=${tokenFor(fields)}` }, status: 401 });
  }
  await request('/api/admin/applications', { headers: { Cookie: `${cookie}tampered` }, status: 401 });
  await request('/api/admin/jobs', { method: 'POST', auth: true, body: { title: 'Cross-origin attempt' }, headers: { Origin: 'https://unrelated.example.com' }, status: 403 });
  assert.equal((await (await request('/auth/session', { auth: true })).json()).user.email, 'lola@geolabs.net');
  await request('/auth/callback?code=untrusted-without-state', { status: 400 });
  const login = await request('/auth/login?returnTo=https://evil.example', { status: 302 });
  assert.match(login.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  assert.match(login.headers.get('set-cookie'), /geolabs_oauth_return=%2Fadmin/);
  await request('/api/submit-application', { status: 405 });
  await request('/api/submit-application-extra', { method: 'POST', body: {}, status: 404 });
  for (const body of [null, [], {}, { ...application('missing-fcra'), applicationData: { ...data, fcrInitials: '' } }, { ...application('bad-agreement'), applicationData: { ...data, drugTestAgreed: 'yes' } }, application('../escape')]) {
    await request('/api/submit-application', { method: 'POST', body, status: 400 });
  }
  for (const malformed of [
    { applicationDate: '' }, { applicationDate: '2026-02-30' }, { applicationDate: '10000-12-01' },
    { certificationDate: '10000-12-01' }, { drugTestDate: '0000-12-01' },
    { eeoName: { unexpected: 'object' } }, { affiliations: ['not', 'text'] },
    { knowEmployeeName: 42 }, { canPerformDuties: 'false' }, { canPerformDuties: 'Maybe' },
    { canPerformDuties: 1 }, { canPerformDuties: ['Yes'] },
    { eeoDate: '2026-02-30' }, { vetDate: 'tomorrow' },
    { vetSignature: 'Invalid\u0000name' }, { veteranStatus: 'unlisted' },
  ]) {
    await request('/api/submit-application', {
      method: 'POST', body: { ...application('malformed-form-response'), applicationData: { ...data, ...malformed } }, status: 400,
    });
  }
  for (const eeoData of [[], 'not an object', { gender: {} }, { gender: 'unlisted' }, { race: true }, { race: 'unlisted' }, { veteranStatus: 'unlisted' }]) {
    await request('/api/submit-application', {
      method: 'POST', body: { ...application('malformed-self-id'), eeoData }, status: 400,
    });
  }
  assert.equal(sent.length, 0, 'Malformed document responses must not send an email.');
  assert.deepEqual(await readdir(directory), [], 'Invalid submissions must not create applicant records.');
  const first = application('http-valid');
  const education = [{ institution: 'Example High School', degree: 'High School Diploma' }, { institution: 'Example College', degree: 'B.S.' }];
  first.applicationData.education = [{ ...education[0], yearCompleted: '1981' }, { ...education[1], yearsCompleted: '4' }];
  Object.assign(first, { stage: 'hired', documents: [{ key: 'stolen', storedFilename: '../../secret' }], resumeStoredFilename: '../../secret', submittedAt: '1900-01-01' });
  const submitted = await (await request('/api/submit-application', { method: 'POST', body: first })).json();
  assert.equal(submitted.applicationId, 'http-valid');
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].to, ['employment@geolabs.net', 'tyamashita@geolabs.net']);
  assert.equal(sent[0].reply_to, 'applicant@example.com');
  assert.equal(sent[0].attachments.length, 7, 'HR receives logo, main PDF, four separate forms, and résumé.');
  assert.equal(sent[0].attachments.at(-1).type, 'application/pdf');
  assert.deepEqual(sent[1].to, ['applicant@example.com']);
  assert.equal(sent[1].attachments.length, 1, 'Applicant confirmation only contains the inline logo.');
  const record = await getApplication(first.id);
  assert.equal(record.stage, 'applied');
  assert.equal(record.applicationData.employment[0].duties, data.employment[0].duties);
  assert.deepEqual(record.applicationData.education, education);
  assert.match(sent[0].html, /Example High School/);
  assert.doesNotMatch(sent[0].html, /1981/);
  assert.equal(record.deliveryStatus, 'delivered');
  assert.notEqual(record.submittedAt, '1900-01-01');
  assert.equal(record.resumeStoredFilename.includes('../'), false);
  const resume = await request(`/api/admin/applications/${first.id}/resume`, { auth: true });
  assert.equal(await resume.text(), '%PDF-test resume');
  assert.equal(resume.headers.get('cache-control'), 'private, no-store');
  for (const document of record.documents) {
    const downloaded = Buffer.from(await (await request(document.url, { auth: true })).arrayBuffer());
    const attachment = sent[0].attachments.find(item => item.filename === document.filename);
    assert.deepEqual(downloaded, Buffer.from(attachment.content, 'base64'), 'HR downloads and email must contain identical completed PDFs.');
    await request(document.url, { status: 401 });
  }
  assert.deepEqual(record.documents.filter(document => document.restricted).map(document => document.key), ['eeo-survey', 'veteran-status']);
  const recordPath = `/api/admin/applications/${first.id}`;
  const rejectionReason = 'Required field experience not demonstrated.\nRevisit for an entry-level opening.';
  await request(recordPath, { method: 'PATCH', body: { stage: 'rejected', rejectionReason }, status: 401 });
  await request(recordPath, { method: 'PATCH', auth: true, body: { stage: 'rejected', rejectionReason }, headers: { Origin: 'https://unrelated.example.com' }, status: 403 });
  for (const body of [
    { stage: 'interview' }, { stage: 'Rejected' }, { stage: null },
    { rejectionReason }, { stage: 'hired', rejectionReason }, { stage: 'applied', rejectionReason: '' },
    { stage: 'rejected', rejectionReason: null }, { stage: 'rejected', rejectionReason: {} },
    { stage: 'rejected', rejectionReason: 'a'.repeat(2001) }, { stage: 'rejected', rejectionReason: 'Not\u0000plain text' },
  ]) {
    await request(recordPath, { method: 'PATCH', auth: true, body, status: 400 });
  }
  assert.equal((await getApplication(first.id)).stage, 'applied');
  const hired = (await (await request(recordPath, {
    method: 'PATCH', auth: true, body: {
      stage: 'hired', stageHistory: [{ changedBy: 'forged' }], auditTrail: [{ performedBy: 'forged' }],
      documents: [{ key: 'stolen', storedFilename: '../../secret' }], resumeStoredFilename: '../../secret',
    },
  })).json()).application;
  assert.equal(hired.stage, 'hired');
  assert.deepEqual(hired.stageHistory.slice(0, -1), record.stageHistory);
  assert.equal(hired.stageHistory.at(-1).changedBy, 'lola@geolabs.net');
  assert.deepEqual(hired.auditTrail.slice(0, -1), record.auditTrail);
  assert.equal(hired.auditTrail.at(-1).performedBy, 'lola@geolabs.net');
  assert.deepEqual(hired.documents, record.documents);
  assert.equal(hired.resumeStoredFilename, record.resumeStoredFilename);

  const reject = () => request(recordPath, { method: 'PATCH', auth: true, body: { stage: 'rejected', rejectionReason: ` \n${rejectionReason}\n ` } });
  const [rejected, retried] = await Promise.all((await Promise.all([reject(), reject()])).map(async response => (await response.json()).application));
  assert.equal(rejected.stage, 'rejected');
  assert.equal(rejected.stageHistory.length, hired.stageHistory.length + 1, 'A duplicated update must not create another stage event.');
  assert.deepEqual(retried.stageHistory, rejected.stageHistory);
  assert.deepEqual(rejected.stageHistory.at(-1), {
    stage: 'rejected', changedAt: rejected.auditTrail.at(-1).performedAt,
    changedBy: 'lola@geolabs.net', note: 'Stage moved to Rejected', rejectionReason,
  });
  assert.equal(rejected.rejectionReason, undefined, 'The reason belongs to the transition, not applicant data.');
  assert.doesNotMatch(JSON.stringify(rejected.auditTrail), /Required field experience/);
  await request(recordPath, { status: 401 });
  const adminRecordResponse = await request(recordPath, { auth: true });
  assert.equal(adminRecordResponse.headers.get('cache-control'), 'no-store');
  assert.equal((await adminRecordResponse.json()).application.stageHistory.at(-1).rejectionReason, rejectionReason);
  const note = { note: 'A stale tab can add a note safely.', createdAt: new Date().toISOString(), authorEmail: 'lola@geolabs.net' };
  const staleNoteUpdate = () => request(recordPath, { method: 'PATCH', auth: true, body: {
    recruiterNotes: [note], stageHistory: record.stageHistory, auditTrail: record.auditTrail,
  } });
  const withNote = (await (await staleNoteUpdate()).json()).application;
  assert.deepEqual(withNote.recruiterNotes, [note]);
  assert.deepEqual(withNote.stageHistory, rejected.stageHistory, 'A stale note update cannot replace stage history or its private reason.');
  assert.deepEqual(withNote.auditTrail.slice(0, -1), rejected.auditTrail, 'A stale note update cannot replace prior audit events.');
  assert.equal(withNote.auditTrail.at(-1).action, 'Note added');
  assert.equal(withNote.auditTrail.at(-1).performedBy, 'lola@geolabs.net');
  assert.deepEqual((await (await staleNoteUpdate()).json()).application.auditTrail, withNote.auditTrail, 'A repeated note update must not add a duplicate audit event.');
  const publicRetry = await request('/api/submit-application', { method: 'POST', body: first });
  assert.doesNotMatch(await publicRetry.text(), /Required field experience/);
  assert.equal(sent.length, 2, 'Retry of delivered application must not resend either email.');
  assert.equal((await getApplication(first.id)).stage, 'rejected');
  assert.deepEqual((await getApplication(first.id)).documents, record.documents);
  for (const document of record.documents) {
    const downloaded = Buffer.from(await (await request(document.url, { auth: true })).arrayBuffer());
    const attachment = sent[0].attachments.find(item => item.filename === document.filename);
    assert.deepEqual(downloaded, Buffer.from(attachment.content, 'base64'), 'Stage updates must not modify completed PDFs.');
  }
  await request(recordPath, { method: 'PATCH', auth: true, body: { stage: 'applied' } });
  await request(recordPath, { method: 'PATCH', auth: true, body: { stage: 'rejected', rejectionReason: '  ' } });
  const rejectedWithoutReason = await getApplication(first.id);
  assert.equal(rejectedWithoutReason.stageHistory.at(-1).rejectionReason, undefined);
  assert.equal(rejectedWithoutReason.stageHistory.at(-3).rejectionReason, rejectionReason);
  assert.equal(sent.length, 2, 'Status changes must not notify applicants or resend application mail.');
  const conflict = await request('/api/submit-application', { method: 'POST', body: { ...first, applicationData: { ...data, lastName: 'Overwrite' } }, status: 409 });
  assert.equal((await conflict.json()).code, 'APPLICATION_ID_CONFLICT');
  const legacyRecord = normalizeSubmission({ ...first, id: 'http-pre-upgrade' });
  const { submissionFingerprint: _fingerprint, submittedAt: _submittedAt, isDraft: _isDraft,
    stage: _stage, status: _status, source: _source, stageHistory: _history, auditTrail: _audit, ...legacySigned } = legacyRecord;
  legacySigned.applicationData.education = [...first.applicationData.education, { yearCompleted: '1983' }];
  const legacyCanonical = JSON.stringify(legacySigned, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
  legacyRecord.submissionFingerprint = createHash('sha256').update(legacyCanonical).digest('hex');
  await upsertSubmittedApplication(legacyRecord, 'delivered');
  const legacyRetry = { ...first, id: legacyRecord.id, applicationData: { ...first.applicationData, education } };
  await request('/api/submit-application', { method: 'POST', body: legacyRetry });
  assert.equal(sent.length, 2, 'A retry with legacy education years removed must not send again.');
  await request('/api/submit-application', {
    method: 'POST', body: { ...legacyRetry, applicationData: { ...legacyRetry.applicationData, education: [{ ...education[0], degree: 'Changed' }, education[1]] } }, status: 409,
  });
  await request('/api/submit-application', {
    method: 'POST', body: { ...legacyRetry, resumeAttachment: { ...legacyRetry.resumeAttachment, content: Buffer.from('Different resume').toString('base64') } }, status: 409,
  });
  assert.equal(getResumePath({ resumeStoredFilename: '../../secret' }), null);
  assert.equal(getApplicationDocumentPath({ documents: [{ key: 'bad', storedFilename: '../secret' }] }, 'bad'), null);

  failHr = true;
  const failed = application('http-delivery-retry');
  await request('/api/submit-application', { method: 'POST', body: failed, status: 502 });
  assert.equal((await getApplication(failed.id)).deliveryStatus, 'delivery_failed');
  assert.equal((await getApplication(failed.id)).documents.length, 5);
  failHr = false;
  await request('/api/submit-application', { method: 'POST', body: failed });
  failConfirmation = true;
  const noConfirmation = await (await request('/api/submit-application', { method: 'POST', body: application('http-confirmation-failure') })).json();
  assert.equal(noConfirmation.ok, true);
  assert.equal(noConfirmation.confirmationSent, false);
  failConfirmation = false;
  const receiptFailure = application('http-receipt-failure');
  await request('/api/submit-application', { method: 'POST', body: receiptFailure });
  const acceptedMailCount = sent.length;
  await request('/api/submit-application', { method: 'POST', body: receiptFailure });
  assert.equal(sent.length, acceptedMailCount, 'A receipt-save error after accepted mail must not resend.');
  uncertainDelivery = true;
  const uncertain = application('http-uncertain');
  const unknown = await request('/api/submit-application', { method: 'POST', body: uncertain, status: 502 });
  assert.equal((await unknown.json()).code, 'DELIVERY_REVIEW_REQUIRED');
  assert.equal((await getApplication(uncertain.id)).deliveryStatus, 'delivery_uncertain');
  uncertainDelivery = false;
  await request('/api/submit-application', { method: 'POST', body: uncertain, status: 409 });

  let release;
  holdDelivery = new Promise(resolve => { release = resolve; });
  const simultaneous = application('http-simultaneous');
  const pending = request('/api/submit-application', { method: 'POST', body: simultaneous });
  // Poll local persisted state to ensure the first request has entered processing.
  for (let i = 0; i < 100 && !await getApplication(simultaneous.id); i++) await new Promise(resolve => setTimeout(resolve, 5));
  const inProgress = await request('/api/submit-application', { method: 'POST', body: simultaneous, status: 409 });
  assert.equal((await inProgress.json()).code, 'SUBMISSION_IN_PROGRESS');
  release();
  await pending;
  holdDelivery = null;
  await updateApplication(simultaneous.id, { deliveryStatus: 'sending' });
  const restarted = createPortalServer({ submit });
  await new Promise(resolve => restarted.listen(0, '127.0.0.1', resolve));
  try {
    const countBeforeRestartRetry = sent.length;
    const restartRetry = await fetch(`http://127.0.0.1:${restarted.address().port}/api/submit-application`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(simultaneous) });
    assert.equal(restartRetry.status, 409);
    assert.equal((await restartRetry.json()).code, 'DELIVERY_REVIEW_REQUIRED');
    assert.equal(sent.length, countBeforeRestartRetry, 'An unresolved send after server restart must be reviewed, never silently sent again.');
    checks += 1;
  } finally { await new Promise(resolve => restarted.close(resolve)); }

  const draft = { email: 'draft@example.com', formData: { firstName: 'Draft TEST', email: 'draft@example.com' }, resumeAttachment: application('').resumeAttachment };
  await request('/api/application-drafts/link', { method: 'POST', body: null, status: 400 });
  failLink = true;
  await request('/api/application-drafts/link', { method: 'POST', body: { draft }, status: 502 });
  assert.deepEqual(JSON.parse(await readFile(join(directory, 'application-drafts.json'), 'utf8')), []);
  failLink = false;
  const created = await (await request('/api/application-drafts/link', { method: 'POST', body: { draft }, status: 201 })).json();
  assert.equal(links[0].email, draft.email);
  assert.equal(new URL(links[0].link).searchParams.get('resume'), created.token);
  assert.equal((await readFile(join(directory, 'application-drafts.json'), 'utf8')).includes(created.token), false);
  const restored = await (await request(`/api/application-drafts/resume?token=${created.token}`)).json();
  assert.equal(restored.draft.resumeAttachment.content, draft.resumeAttachment.content);
  await request('/api/application-drafts', { method: 'PUT', body: { draft }, status: 401 });
  await request('/api/application-drafts', { method: 'PUT', body: { draft: { ...draft, resumeAttachment: null } }, headers: { Authorization: `Bearer ${created.token}` } });
  assert.equal((await (await request(`/api/application-drafts/resume?token=${created.token}`)).json()).draft.resumeAttachment, null);
  assert.deepEqual(await readdir(join(directory, 'draft-resumes')), []);
  await request('/api/application-drafts', { method: 'DELETE', headers: { Authorization: `Bearer ${created.token}` } });
  await request(`/api/application-drafts/resume?token=${created.token}`, { status: 404 });

  await Promise.all(Array.from({ length: 12 }, () => request('/api/jobs')));
  const job = { id: 'http-job', title: 'HTTP Test Role', status: 'draft', internalNotes: 'HR-only confidential discussion', hiringManagerEmail: 'private@example.com', recruiterEmail: 'private-recruiter@example.com' };
  await request('/api/admin/jobs', { method: 'POST', body: job, auth: true, status: 201 });
  await request('/api/jobs/http-job', { status: 404 });
  await request('/api/admin/jobs/http-job', { auth: true });
  await request('/api/admin/jobs/http-job', { method: 'PATCH', body: { status: 'published' }, auth: true });
  const publicJob = (await (await request('/api/jobs/http-job')).json()).job;
  assert.equal(publicJob.internalNotes, undefined);
  assert.equal(publicJob.hiringManagerEmail, undefined);
  assert.equal(publicJob.recruiterEmail, undefined);
  assert.equal((await (await request('/api/admin/jobs/http-job', { auth: true })).json()).job.internalNotes, job.internalNotes);
  await request('/api/admin/jobs', { method: 'POST', body: job, auth: true, status: 409 });
  for (const body of [null, [], { title: '' }]) await request('/api/admin/jobs', { method: 'POST', body, auth: true, status: 400 });
  await request('/api/admin/jobs/http-job', { method: 'PATCH', body: null, auth: true, status: 400 });
  await request('/api/admin/jobs/http-job', { method: 'DELETE', auth: true });
  await request('/api/jobs/http-job', { status: 404 });
  await request('/api/admin/applications/http-valid', { method: 'DELETE', auth: true });
  await request('/api/admin/applications/http-valid/resume', { auth: true, status: 404 });
  await request('/assets/missing-test.js', { status: 404 });
  await request('/api/admin/jobs/%FF', { auth: true, status: 400 });
  console.log(`Server HTTP integration passed: ${checks} requests covering auth, private stage updates, validation, duplicate submits, email routing, saved PDFs/resumes, failure recovery, drafts, and jobs. No external email or production data used.`);
} finally {
  await new Promise(resolve => server.close(resolve));
  await rm(directory, { recursive: true, force: true });
}
