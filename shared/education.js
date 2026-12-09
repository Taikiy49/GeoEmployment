export const EDUCATION_FIELDS = ['institution', 'location', 'degree', 'field'];

export const emptyEducation = () => Object.fromEntries(EDUCATION_FIELDS.map(key => [key, '']));

// Keep only the education details we ask for, including for drafts from older clients.
export const educationEntriesWithoutDates = entries => (Array.isArray(entries) ? entries : []).map(record =>
  Object.fromEntries(EDUCATION_FIELDS.filter(key => Object.hasOwn(record || {}, key)).map(key => [key, record[key]])),
);

export const hasEducationDetails = record => EDUCATION_FIELDS.some(key => String(record?.[key] ?? '').trim());
