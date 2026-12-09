import { createHash, randomUUID } from 'node:crypto';
import { MAX_RESUME_BYTES, RESUME_SIZE_ERROR } from '../src/lib/resumeLimits.js';
import { APPLICATION_DOCUMENTS } from '../shared/application-documents.js';
import { REQUIRED_APPLICATION_FIELDS, isValidApplicationDate } from '../shared/application-validation.js';
import { educationEntriesWithoutDates, hasEducationDetails } from '../shared/education.js';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const canonicalJson = value => JSON.stringify(value, (_key, item) => isObject(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const fingerprint = ({
  id, requisitionId, requisitionTitle, firstName, lastName, email, phone, positionAppliedFor,
  preferredLocation, applicationData, eeoData, resumeAttachment,
}) => createHash('sha256').update(canonicalJson({
  id, requisitionId, requisitionTitle, firstName, lastName, email, phone, positionAppliedFor,
  preferredLocation, applicationData, eeoData, resumeAttachment,
})).digest('hex');
const SELF_ID_FIELDS = { eeoGender: 'gender', eeoRace: 'race', veteranStatus: 'veteranStatus' };
const LEGACY_SELF_ID_VALUES = {
  eeoGender: ['noAnswer', 'I do not wish to disclose.'],
  eeoRace: ['noAnswer'],
};

function validateDocumentResponse(field, value) {
  // No response is not a negative response, and a client may explicitly clear
  // a previous choice.
  if (value === undefined || value === null || value === '') return;
  if (field.type === 'select') {
    // Older clients posted this answer as a checkbox. Accept both booleans
    // without rewriting stored/fingerprinted submissions from those clients.
    if (field.key === 'canPerformDuties' && typeof value === 'boolean') return;
    if (!field.choices.includes(value)) throw new Error(`Choose one of the listed options for ${field.label}, or leave it blank.`);
    return;
  }
  if (field.type === 'checkbox') {
    if (typeof value !== 'boolean') throw new Error(`Invalid ${field.label} response.`);
    return;
  }
  if (typeof value !== 'string' || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)) {
    throw new Error(`Invalid ${field.label} response.`);
  }
  if (!value.trim()) return;
  if (field.type === 'date' && !isValidApplicationDate(value)) throw new Error(`Enter a valid date for ${field.label}.`);
  if (field.type === 'radio'
      && !field.options.some(option => option.value === value)
      && !(LEGACY_SELF_ID_VALUES[field.key] || []).includes(value)) {
    throw new Error(`Choose one of the listed options for ${field.label}, or leave it blank.`);
  }
}

function validateDocumentResponses(data, eeoData) {
  if (eeoData != null && !isObject(eeoData)) throw new Error('Invalid self-identification responses.');
  for (const document of APPLICATION_DOCUMENTS) {
    for (const field of document.fields) {
      validateDocumentResponse(field, data[field.key]);
      const source = SELF_ID_FIELDS[field.key];
      if (source && eeoData && Object.hasOwn(eeoData, source)) validateDocumentResponse(field, eeoData[source]);
    }
  }
}

export function normalizeSubmission(body) {
  if (!isObject(body) || !isObject(body.applicationData)) {
    throw new Error('A completed application is required.');
  }
  const data = { ...body.applicationData };
  const missing = REQUIRED_APPLICATION_FIELDS.filter(([key]) => typeof data[key] !== 'string' || !data[key].trim()).map(([, label]) => label);
  for (const [prefix, label] of [['certification', 'Employment Certification'], ['drugTest', 'Alcohol & Drug Testing agreement']]) {
    if (data[`${prefix}Agreed`] !== true || typeof data[`${prefix}Signature`] !== 'string'
      || !data[`${prefix}Signature`].trim() || !isValidApplicationDate(data[`${prefix}Date`])) missing.push(`Sign, date, and accept the ${label}`);
  }
  if (missing.length) throw new Error(`Complete these required items before submitting: ${missing.join('; ')}.`);
  if (!isValidApplicationDate(data.applicationDate)) throw new Error('Enter a valid date of application.');
  validateDocumentResponses(data, body.eeoData);
  data.email = data.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new Error('Enter a valid email address.');
  for (const field of ['employment', 'education', 'references']) {
    if (data[field] !== undefined && (!Array.isArray(data[field]) || data[field].some(item => !isObject(item)))) {
      throw new Error(`Invalid ${field} entries.`);
    }
  }
  if (Array.isArray(data.education)) data.education = educationEntriesWithoutDates(data.education);
  if (body.id !== undefined && (typeof body.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(body.id))) {
    throw new Error('Invalid application reference.');
  }
  const resume = body.resumeAttachment;
  if (resume != null && (!isObject(resume) || typeof resume.filename !== 'string' || !resume.filename.trim()
    || typeof resume.content !== 'string' || !resume.content || !/^[A-Za-z0-9+/]*={0,2}$/.test(resume.content)
    || resume.content.length % 4 !== 0)) throw new Error('The résumé attachment is invalid. Please attach it again.');
  if (resume && Buffer.byteLength(resume.content, 'base64') > MAX_RESUME_BYTES) {
    throw Object.assign(new Error(RESUME_SIZE_ERROR), { status: 413 });
  }
  // Remove obsolete/sensitive transient fields before storing the signed application.
  for (const key of Object.keys(data)) {
    if (key.startsWith('disability') || ['resumeAttachment', 'resumeParsedPreview', 'resumeFileUrl'].includes(key)) delete data[key];
  }
  const now = new Date().toISOString();
  const application = {
    id: body.id || randomUUID(),
    requisitionId: typeof body.requisitionId === 'string' ? body.requisitionId : null,
    requisitionTitle: typeof body.requisitionTitle === 'string' ? body.requisitionTitle : data.positionAppliedFor,
    firstName: data.firstName.trim(), lastName: data.lastName.trim(), email: data.email,
    phone: data.phone || data.cell || '', positionAppliedFor: data.positionAppliedFor,
    preferredLocation: data.preferredLocation, applicationData: data,
    eeoData: Object.fromEntries(['gender', 'race', 'veteranStatus'].map(key => [key, typeof body.eeoData?.[key] === 'string' ? body.eeoData[key] : ''])),
    ...(resume ? { resumeAttachment: { filename: resume.filename, content: resume.content, type: typeof resume.type === 'string' ? resume.type : 'application/octet-stream' } } : {}),
  };
  const submissionFingerprint = fingerprint(application);
  return {
    ...application, submissionFingerprint, submittedAt: now,
    isDraft: false, stage: 'applied', status: 'active', source: 'applicant_portal',
    stageHistory: [{ stage: 'applied', changedAt: now, changedBy: 'applicant', note: 'Application submitted' }],
    auditTrail: [{ action: 'Application submitted', performedBy: application.email, performedAt: now, details: 'Initial submission via applicant portal' }],
  };
}

export function matchesSubmissionFingerprint(existing, submission) {
  if (existing.submissionFingerprint === submission.submissionFingerprint) return true;
  const legacyEducation = existing.applicationData?.education;
  if (!Array.isArray(legacyEducation) || !legacyEducation.some(row => Object.hasOwn(row || {}, 'yearCompleted'))) return false;

  // Allow a retry of an older signed record when removing education years (or
  // now-empty rows) was the only change. Other inputs, including the résumé
  // attachment, must still match the original signed fingerprint.
  const substantiveEducation = rows => canonicalJson(educationEntriesWithoutDates(rows).filter(hasEducationDetails));
  if (substantiveEducation(legacyEducation) !== substantiveEducation(submission.applicationData.education)) return false;
  return existing.submissionFingerprint === fingerprint({
    ...submission,
    applicationData: { ...submission.applicationData, education: legacyEducation },
  });
}
