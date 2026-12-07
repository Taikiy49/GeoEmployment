export const EDUCATION_LEVELS = [
  ['less-than-high-school', 'Less than high school diploma'],
  ['high-school', 'High school diploma or GED'],
  ['some-college', 'Some college, no degree'],
  ['associate', 'Associate’s degree'],
  ['bachelor', 'Bachelor’s degree'],
  ['master', 'Master’s degree'],
  ['professional', 'Professional degree'],
  ['doctorate', 'Doctorate'],
  ['trade-vocational', 'Trade, technical, or vocational program'],
  ['other', 'Other'],
].map(([value, label]) => ({ value, label }));

export function getEducationLevelLabel(value) {
  if (typeof value !== 'string') return '';
  const key = value.replaceAll('_', '-');
  return EDUCATION_LEVELS.find(option => option.value === key)?.label || value;
}
