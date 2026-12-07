import React, { useId, useRef } from 'react';
import { GraduationCap, Plus, Trash2 } from 'lucide-react';
import FormSection from '../app/FormSection';
import FormField from '../app/FormField';
import NavigationButtons from '../app/NavigationButtons';
import { EDUCATION_LEVELS } from '@/lib/educationOptions';

export default function EducationStep({ formData, setFormData, onNext, onBack }) {
  const id = useId();
  const addButton = useRef(null);
  const emptyEducation = () => ({ institution: '', location: '', degree: '', field: '', yearCompleted: '' });
  const education = [...(Array.isArray(formData.education) ? formData.education : [])];
  while (education.length < 2) education.push(emptyEducation());

  const updateEduLevel = (value) => {
    setFormData(prev => ({
      ...prev,
      highestEducationLevel: value,
      education: ['less-than-high-school', 'high-school'].includes(value)
        ? (prev.education || []).map(item => ({ ...item, yearCompleted: '' }))
        : (prev.education || []),
    }));
  };

  const addEducation = () => {
    setFormData(prev => ({
      ...prev,
      education: [...education, emptyEducation()],
    }));
  };

  const removeEducation = (index, event) => {
    if (education.length <= 2) return;
    // The focused button may disappear or now represent a different entry.
    if (document.activeElement === event.currentTarget) addButton.current?.focus();
    setFormData(prev => ({
      ...prev,
      education: education.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const updateEdu = (index, field, value) => {
    setFormData(prev => {
      const edu = [...prev.education];
      edu[index] = { ...edu[index], [field]: value };
      return { ...prev, education: edu };
    });
  };

  return (
    <div>
      <FormSection
        title="Education History"
        description="List your education background, starting with the most recent."
      >
        <div className="max-w-xl">
          <FormField
            label="Highest Level of Education Completed"
            type="select"
            value={formData.highestEducationLevel}
            onChange={(v) => updateEduLevel(v)}
            placeholder="Select one…"
            options={EDUCATION_LEVELS}
            required
            hint="High-school graduation dates are not requested. Postsecondary years are optional and used only for credential verification."
          />
        </div>
        <div className="space-y-5">
          {education.map((edu, i) => (
            <div key={i} role="group" aria-labelledby={`${id}-education-${i}`} className="rounded-lg border border-brand-line bg-white">
              <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 rounded-t-lg border-b border-brand-line bg-brand-soft px-4 sm:px-5">
                <div className="flex items-center gap-2.5 py-3">
                  <GraduationCap aria-hidden="true" className="size-4 shrink-0 text-brand-muted" />
                  <h4 id={`${id}-education-${i}`} className="text-sm font-semibold text-brand">Education {i + 1}</h4>
                </div>
                {education.length > 2 && (
                  <button
                    type="button"
                    onClick={(event) => removeEducation(i, event)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-brand-muted hover:bg-red-50 hover:text-red-700"
                    aria-label={`Remove education ${i + 1}`}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5 shrink-0" /> Remove
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-x-5 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
                <FormField
                  label="Institution Name"
                  value={edu.institution}
                  onChange={(v) => updateEdu(i, 'institution', v)}
                  className="sm:col-span-2"
                  placeholder="University or school name"
                />
                <FormField
                  label="City / State or Country"
                  value={edu.location}
                  onChange={(v) => updateEdu(i, 'location', v)}
                  placeholder="e.g., Honolulu, HI"
                />
                <FormField
                  label="Degree / Diploma"
                  value={edu.degree}
                  onChange={(v) => updateEdu(i, 'degree', v)}
                  placeholder="e.g., B.S., M.S., Ph.D."
                />
                <FormField
                  label="Field of Study"
                  value={edu.field}
                  onChange={(v) => updateEdu(i, 'field', v)}
                  placeholder="e.g., Environmental Science"
                />
                <FormField
                  label="Year Completed"
                  value={edu.yearCompleted}
                  onChange={(v) => updateEdu(i, 'yearCompleted', v)}
                  placeholder="e.g., 2020"
                />
              </div>
            </div>
          ))}
        </div>
        <button
          ref={addButton}
          type="button"
          onClick={addEducation}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-brand-line bg-white px-3 text-sm font-semibold text-brand transition-colors hover:border-brand hover:bg-brand-soft"
        >
          <Plus aria-hidden="true" className="size-4 shrink-0" /> Add education
        </button>
        <div className="border-t border-brand-line pt-5">
          <FormField
            label="Additional Education"
            type="textarea"
            value={formData.educationAdditional}
            onChange={(v) => setFormData(prev => ({ ...prev, educationAdditional: v }))}
            rows={3}
            placeholder="Additional schools, in-progress programs, licenses, or certifications"
          />
        </div>
      </FormSection>

      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
