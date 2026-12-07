import React, { useId } from 'react';
import FormSection from '../app/FormSection';
import NavigationButtons from '../app/NavigationButtons';

export default function AffiliationsStep({ formData, setFormData, onNext, onBack }) {
  const update = (field, value) => setFormData(prev => ({ ...prev, [field]: value }));
  const value = formData.affiliations || '';
  const maxRecommended = 800;
  const id = useId();

  return (
    <div>
      <FormSection
        title="Professional Affiliations"
        description="This section is optional. List any memberships, licenses, or professional organizations relevant to your work. If none apply, you may enter 'N/A'."
      >
        <div className="space-y-2">
          <label htmlFor={`${id}-affiliations`} className="block text-xs font-medium text-brand">
            Professional Affiliations, Licenses & Memberships
          </label>
          <textarea
            id={`${id}-affiliations`}
            name="affiliations"
            aria-describedby={`${id}-hint`}
            rows={10}
            value={value}
            onChange={e => update('affiliations', e.target.value)}
            placeholder={`Examples:\n• ASCE Member (since 2022)\n• ACI Concrete Field Testing Technician – Grade I\n• Engineer-in-Training (EIT), State of Hawaii\n• OSHA 30-Hour Construction Safety`}
            className="w-full px-3 py-2.5 text-sm border border-brand-line rounded-lg resize-y placeholder:text-brand-muted focus:outline-none focus:ring-2 focus:ring-bronze/30 focus:border-bronze"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-brand-muted">
            <p id={`${id}-hint`}>You can list relevant credentials, organizations, or trade unions in bullet form.</p>
            <span className={`tabular-nums ${value.length > maxRecommended ? 'text-amber-700' : ''}`}>
              {value.length} / {maxRecommended} recommended
            </span>
          </div>
        </div>
      </FormSection>

      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
