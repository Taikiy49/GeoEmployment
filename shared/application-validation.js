export const REQUIRED_APPLICATION_FIELDS = [
  ['applicationDate', 'Date of application'],
  ['firstName', 'First name'], ['lastName', 'Last name'], ['email', 'Email address'],
  ['address', 'Street address'], ['city', 'City'], ['state', 'State'], ['zip', 'ZIP code'],
  ['positionAppliedFor', 'Position applied for'], ['preferredLocation', 'Preferred office location'],
  ['certifyInitials', 'Reference authorization initials'],
  ['medInitials', 'Medical-policy acknowledgment initials'], ['fcrInitials', 'FCRA disclosure initials'],
  ['highestEducationLevel', 'Highest education level'],
];

export const isValidApplicationDate = value => typeof value === 'string' && /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
