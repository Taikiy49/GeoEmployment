import React, { useId } from 'react';
import { Briefcase } from 'lucide-react';
import FormSection from '../app/FormSection';
import FormField from '../app/FormField';
import NavigationButtons from '../app/NavigationButtons';

export default function EmploymentStep({ formData, setFormData, onNext, onBack }) {
  const id = useId();
  const updateJob = (index, field, value) => {
    setFormData(prev => {
      const emp = [...prev.employment];
      emp[index] = { ...emp[index], [field]: value };
      return { ...prev, employment: emp };
    });
  };

  return (
    <div>
      <FormSection
        title="Employment History"
        description="Please list your three most recent employers, starting with the most recent."
      >
        <div className="space-y-6">
          {formData.employment.map((job, i) => (
            <div key={i} role="group" aria-labelledby={`${id}-employer-${i}`} className="rounded-lg border border-brand-line bg-white">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-t-lg border-b border-brand-line bg-brand-soft px-4 py-3 sm:px-5">
                <Briefcase aria-hidden="true" className="size-4 shrink-0 text-brand-muted" />
                <h4 id={`${id}-employer-${i}`} className="text-sm font-semibold text-brand">
                  Employer {i + 1} of 3
                </h4>
                {i === 0 && (
                  <span className="ml-auto text-xs text-brand-muted">
                    Most recent
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-x-5 gap-y-4 p-4 sm:grid-cols-2 sm:p-5">
                <FormField
                  label="Company Name"
                  value={job.company}
                  onChange={(v) => updateJob(i, 'company', v)}
                  placeholder="Company name"
                />
                <FormField
                  label="Company Address"
                  value={job.address}
                  onChange={(v) => updateJob(i, 'address', v)}
                  placeholder="Street, city, state, ZIP"
                />
                <FormField
                  label="Phone"
                  type="tel"
                  value={job.phone}
                  onChange={(v) => updateJob(i, 'phone', v)}
                  placeholder="(000) 000-0000"
                />
                <FormField
                  label="Position / Title"
                  value={job.position}
                  onChange={(v) => updateJob(i, 'position', v)}
                />
                <FormField
                  label="Date Employed From"
                  type="month"
                  value={job.dateFrom}
                  onChange={(v) => updateJob(i, 'dateFrom', v)}
                />
                <FormField
                  label="Date Employed To"
                  type="month"
                  value={job.dateTo}
                  onChange={(v) => updateJob(i, 'dateTo', v)}
                  hint="Leave blank if current"
                />
                <FormField
                  label="Primary Duties / Responsibilities"
                  type="textarea"
                  value={job.duties}
                  onChange={(v) => updateJob(i, 'duties', v)}
                  className="sm:col-span-2"
                  rows={3}
                  placeholder="Describe your main responsibilities..."
                />
                <FormField
                  label="Reason for Leaving"
                  value={job.reasonForLeaving}
                  onChange={(v) => updateJob(i, 'reasonForLeaving', v)}
                  placeholder="e.g., Career advancement"
                />
                <FormField
                  label="Supervisor Name / Title"
                  value={job.supervisor}
                  onChange={(v) => updateJob(i, 'supervisor', v)}
                  placeholder="e.g., John Smith, Director"
                />
              </div>
            </div>
          ))}
        </div>
      </FormSection>

      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
