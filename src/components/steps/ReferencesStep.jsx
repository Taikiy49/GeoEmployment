import React, { useId } from 'react';
import { Users } from 'lucide-react';
import FormSection from '../app/FormSection';
import FormField from '../app/FormField';
import NavigationButtons from '../app/NavigationButtons';
import { REFERENCE_AUTHORIZATION_TEXT } from '@/lib/legalTexts';

export default function ReferencesStep({ formData, setFormData, onNext, onBack }) {
  const id = useId();
  const updateRef = (index, field, value) => {
    setFormData(prev => {
      const refs = [...prev.references];
      refs[index] = { ...refs[index], [field]: value };
      return { ...prev, references: refs };
    });
  };

  return (
    <div>
      <FormSection
        title="Professional References"
        description="Please provide three professional references who can speak to your qualifications."
      >
        <div className="space-y-5">
          {formData.references.map((ref, i) => (
            <div key={i} role="group" aria-labelledby={`${id}-reference-${i}`} className="rounded-lg border border-brand-line bg-white">
              <div className="flex items-center gap-2.5 rounded-t-lg border-b border-brand-line bg-brand-soft px-4 py-3 sm:px-5">
                <Users aria-hidden="true" className="size-4 shrink-0 text-brand-muted" />
                <h4 id={`${id}-reference-${i}`} className="text-sm font-semibold text-brand">Reference {i + 1} of 3</h4>
              </div>
              <div className="grid grid-cols-1 gap-x-5 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
                <FormField
                  label="Full Name"
                  value={ref.name}
                  onChange={(v) => updateRef(i, 'name', v)}
                  placeholder="First and last name"
                />
                <FormField
                  label="Title"
                  value={ref.title || ''}
                  onChange={(v) => updateRef(i, 'title', v)}
                  placeholder="e.g., Project Manager"
                />
                <FormField
                  label="Company / Organization"
                  value={ref.company}
                  onChange={(v) => updateRef(i, 'company', v)}
                  placeholder="Company name"
                />
                <FormField
                  label="Phone Number"
                  type="tel"
                  value={ref.phone}
                  onChange={(v) => updateRef(i, 'phone', v)}
                  placeholder="(000) 000-0000"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-brand-line bg-brand-soft p-4 sm:p-5">
          <h4 className="mb-2 text-sm font-semibold text-brand">Reference authorization</h4>
          <p className="max-w-[70ch] text-sm leading-relaxed text-brand">
            {REFERENCE_AUTHORIZATION_TEXT}
          </p>
          <div className="mt-3 max-w-[12rem]">
            <FormField
              label="Applicant's Initials"
              value={formData.certifyInitials}
              onChange={(v) => setFormData(prev => ({ ...prev, certifyInitials: v.toUpperCase().slice(0, 4) }))}
              placeholder="e.g., TY"
              required
            />
          </div>
        </div>
      </FormSection>

      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
