import { REQUIRED_APPLICATION_FIELDS, isValidApplicationDate } from '../../shared/application-validation.js';

const FIELD_DESTINATIONS = {
  applicationDate: { step: 1, task: 1, section: 'Position information' },
  positionAppliedFor: { step: 1, task: 1, section: 'Position information' },
  preferredLocation: { step: 1, task: 1, section: 'Position information' },
  firstName: { step: 1, task: 2, section: 'Personal information' },
  lastName: { step: 1, task: 2, section: 'Personal information' },
  email: { step: 1, task: 2, section: 'Personal information' },
  address: { step: 1, task: 2, section: 'Personal information' },
  city: { step: 1, task: 2, section: 'Personal information' },
  state: { step: 1, task: 2, section: 'Personal information' },
  zip: { step: 1, task: 2, section: 'Personal information' },
  highestEducationLevel: { step: 2, task: 1, section: 'Education' },
  certifyInitials: { step: 3, task: 0, section: 'Reference authorization' },
  medInitials: { step: 3, task: 1, section: 'Medical authorization' },
  fcrInitials: { step: 3, task: 3, section: 'FCRA disclosure' },
};

const issue = (key, label, destination) => ({ key, label, ...destination });
const certification = { step: 3, task: 3, section: 'Employment certification' };
const drugPolicy = { step: 4, task: 0, section: 'Drug policy agreement' };
const requiredTasks = [...new Map([
  ...REQUIRED_APPLICATION_FIELDS.map(([key]) => FIELD_DESTINATIONS[key]), certification, drugPolicy,
].map(task => [`${task.step}:${task.task}`, task])).values()];

export function getApplicationProgress(issues) {
  const completeTasks = requiredTasks.filter(task => !issues.some(issue => issue.step === task.step && issue.task === task.task));
  return { requiredTasks, completeTasks };
}

export function getSubmissionIssues(formData, requiredFields = REQUIRED_APPLICATION_FIELDS) {
  const issues = requiredFields
    .filter(([key]) => typeof formData[key] !== 'string' || !formData[key].trim())
    .map(([key, label]) => issue(
      key,
      label,
      FIELD_DESTINATIONS[key] || { step: 1, task: 2, section: 'Personal information' },
    ));

  if (typeof formData.email === 'string' && formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
    issues.push(issue('emailFormat', 'Enter a complete email address, such as name@example.com', {
      step: 1,
      task: 2,
      section: 'Personal information',
    }));
  }

  if (formData.applicationDate && !isValidApplicationDate(formData.applicationDate)) {
    issues.push(issue('applicationDateFormat', 'Enter a valid date of application', FIELD_DESTINATIONS.applicationDate));
  }
  const signed = (agreed, signature, date) => agreed === true && typeof signature === 'string'
    && Boolean(signature.trim()) && isValidApplicationDate(date);
  if (!signed(formData.certificationAgreed, formData.certificationSignature, formData.certificationDate)) {
    issues.push(issue('employmentCertification', 'Sign, date, and accept the Employment Certification', certification));
  }
  if (!signed(formData.drugTestAgreed, formData.drugTestSignature, formData.drugTestDate)) {
    issues.push(issue('drugAgreement', 'Sign, date, and accept the Alcohol & Drug Testing agreement', drugPolicy));
  }
  for (const [key, label, task] of [['eeoDate', 'EEO survey', 0], ['vetDate', 'Veteran status', 1]]) {
    if (formData[key] && !isValidApplicationDate(formData[key])) {
      issues.push(issue(key, `Enter a valid date for ${label}, or leave it blank`, { step: 5, task, section: label }));
    }
  }

  return issues;
}
