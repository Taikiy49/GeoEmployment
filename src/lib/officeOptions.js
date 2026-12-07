export const OFFICE_OPTIONS = [
  { value: 'No preference – Open to available opportunities', label: 'No preference — Open to opportunities' },
  { value: 'Oahu – 94-429 Koaki Street, Suite 200, Waipahu, HI 96797', label: 'Oʻahu — Waipahu, HI', aliases: ['waipahu, hi', 'oahu, hi'] },
  { value: 'Maui – 780 Alua Street, 1st Floor, Wailuku, HI 96793', label: 'Maui — Wailuku, HI', aliases: ['maui, hi', 'wailuku, hi'] },
  { value: 'Kauai – 1639 Haleukana Street, Unit #5, Lihue, HI 96766', label: 'Kauaʻi — Līhuʻe, HI', aliases: ['kauai, hi', 'lihue, hi'] },
  { value: 'Oakland – 344 20th Street, Suite 340, Oakland, CA 94612', label: 'Oakland — Oakland, CA', aliases: ['oakland, ca'] },
];

// Job postings use short office names. Radix requires the actual option value.
export function officeOptionValue(value) {
  const clean = String(value || '').trim().toLowerCase();
  return OFFICE_OPTIONS.find(option => option.value.toLowerCase() === clean || option.aliases?.includes(clean))?.value || '';
}
