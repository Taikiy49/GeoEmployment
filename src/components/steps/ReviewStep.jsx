import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Pencil } from 'lucide-react';
import FormSection from '../app/FormSection';
import NavigationButtons from '../app/NavigationButtons';
import { getSubmissionIssues } from '@/lib/applicationValidation';
import { getEducationLevelLabel } from '@/lib/educationOptions';

export default function ReviewStep({ formData, onBack, onSubmit, onNavigate, requiredFields = [] }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submitErrorRef = useRef(null);
  const submissionIssues = getSubmissionIssues(formData, requiredFields);
  const cannotSubmit = submissionIssues.length > 0;
  const actionGroups = new Map();
  const employment = (formData.employment || []).filter(hasEnteredDetails);
  const education = (formData.education || []).filter(hasEnteredDetails);

  useEffect(() => {
    if (submitError) submitErrorRef.current?.focus();
  }, [submitError]);

  submissionIssues.forEach(({ step, task, section, label }) => {
    const groupKey = `${step}:${task}`;
    const existing = actionGroups.get(groupKey) || { step, task, title: section, items: [] };
    existing.items.push(label);
    actionGroups.set(groupKey, existing);
  });
  const requiredActions = [...actionGroups.values()];

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setSubmitError('');
    try {
      await onSubmit();
    } catch (error) {
      setSubmitError(error.message || 'We could not submit your application. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <FormSection
        title="Review & Submit"
        description={cannotSubmit
          ? 'You’re almost done. Complete the items below, then return here to submit.'
          : 'Everything required is complete. Review your information, then submit when you’re ready.'}
      >
        <div className="space-y-4">
          {cannotSubmit ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-amber-950">
                    {submissionIssues.length} required {submissionIssues.length === 1 ? 'item needs' : 'items need'} your attention
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-amber-800">
                    These are the exact items blocking submission. Select one and we’ll open the specific screen where it can be completed.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {requiredActions.map(action => (
                  <button
                    key={`${action.step}:${action.task}`}
                    type="button"
                    onClick={() => onNavigate(action.step, action.task)}
                    className="group flex min-w-0 items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3 py-3 text-left transition-colors hover:border-brand hover:bg-brand-soft"
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">{action.title}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        {action.items.join(', ')}
                      </span>
                    </span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4 flex-shrink-0 text-brand transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 flex-shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold text-emerald-900">Ready to submit</p>
                <p className="text-xs text-emerald-700">All required information and signatures are complete.</p>
              </div>
            </div>
          )}

          <ReviewBlock title="Personal Information" onEdit={() => onNavigate(1, 2)}>
            <ReviewRow label="Name" value={[formData.firstName, formData.middleName, formData.lastName].filter(Boolean).join(' ')} />
            <ReviewRow label="Email" value={formData.email} />
            <ReviewRow label="Home Phone" value={formData.phone} />
            <ReviewRow label="Cell Phone" value={formData.cell} />
            <ReviewRow label="Address" value={[formData.address, formData.city, formData.state, formData.zip].filter(Boolean).join(', ')} />
          </ReviewBlock>

          <ReviewBlock title="Application Details" onEdit={() => onNavigate(1, 1)}>
            <ReviewRow label="Position" value={formData.positionAppliedFor} />
            <ReviewRow label="Location" value={formData.preferredLocation} />
            <ReviewRow label="Driver's License" value={formData.driverLicense} />
            <ReviewRow label="Application Date" value={formData.applicationDate} />
            <ReviewRow label="Available Start" value={formData.availableStartDate} />
            <ReviewRow label="Résumé" value={formData.resumeFileUrl ? formData.resumeFileName || 'Attached' : 'No attachment'} onEdit={() => onNavigate(1, 0)} />
          </ReviewBlock>

          <ReviewBlock title="Employment History" onEdit={() => onNavigate(2, 0)}>
            {employment.length === 0 && <p className="text-xs text-brand-muted">No employment history entered.</p>}
            {employment.map((job, i) => (
              <div key={i} className="mb-2 last:mb-0">
                <p className="break-words text-sm font-medium text-brand">{[job.position, job.company].filter(Boolean).join(' at ') || `Employment entry ${i + 1}`}</p>
                {(job.dateFrom || job.dateTo) && (
                  <p className="break-words text-xs text-brand-muted">{[job.dateFrom, job.dateTo || 'Present'].filter(Boolean).join(' — ')}</p>
                )}
              </div>
            ))}
          </ReviewBlock>

          <ReviewBlock title="Education" onEdit={() => onNavigate(2, 1)}>
            <ReviewRow label="Highest Level" value={getEducationLevelLabel(formData.highestEducationLevel)} />
            {education.map((edu, i) => (
              <div key={i} className="mb-2 last:mb-0">
                <p className="break-words text-sm font-medium text-brand">{[edu.degree, edu.field].filter(Boolean).join(' — ') || edu.institution || `Education entry ${i + 1}`}</p>
                <p className="break-words text-xs text-brand-muted">{[edu.degree || edu.field ? edu.institution : '', edu.location, edu.yearCompleted].filter(Boolean).join(', ')}</p>
              </div>
            ))}
          </ReviewBlock>

          <ReviewBlock title="Certifications & Acknowledgments">
            <ReviewRow
              label="Reference Authorization"
              value={formData.certifyInitials ? `Initialed: ${formData.certifyInitials}` : 'Missing initials'}
              onEdit={() => onNavigate(3, 0)}
            />
            <ReviewRow
              label="Medical Policy"
              value={formData.medInitials ? `Initialed: ${formData.medInitials}` : 'Missing initials'}
              onEdit={() => onNavigate(3, 1)}
            />
            <ReviewRow
              label="Certification & Disclosures"
              value={<>
                <span className="block">FCRA: {formData.fcrInitials ? `Initialed: ${formData.fcrInitials}` : 'Missing initials'}</span>
                <span className="block">{signatureSummary(formData.certificationAgreed, formData.certificationSignature, formData.certificationDate)}</span>
              </>}
              onEdit={() => onNavigate(3, 3)}
            />
          </ReviewBlock>

          <ReviewBlock title="Alcohol & Drug Testing Agreement" onEdit={() => onNavigate(4, 0)}>
            <ReviewRow
              label="Applicant Signature"
              value={signatureSummary(formData.drugTestAgreed, formData.drugTestSignature, formData.drugTestDate)}
            />
          </ReviewBlock>

          <ReviewBlock title="Voluntary Self-Identification Records">
            <ReviewRow
              label="EEO Survey"
              value={[formData.eeoGender || formData.eeoRace ? 'Response selected' : 'No selection', formData.eeoName, formData.eeoDate].filter(Boolean).join(' · ')}
              onEdit={() => onNavigate(5, 0)}
            />
            <ReviewRow
              label="Veteran Form"
              value={[formData.veteranStatus === 'noAnswer' ? 'Declined to self-identify' : formData.veteranStatus ? 'Response selected' : 'No selection', formData.vetSignature, formData.vetDate].filter(Boolean).join(' · ')}
              onEdit={() => onNavigate(5, 1)}
            />
          </ReviewBlock>

          {submitError && (
            <div ref={submitErrorRef} role="alert" tabIndex={-1} className="flex scroll-mt-28 items-start gap-2 p-4 rounded-lg bg-red-50 border border-red-200">
              <AlertCircle aria-hidden="true" className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
              <p className="min-w-0 break-words text-xs text-red-700">{submitError}</p>
            </div>
          )}
        </div>
      </FormSection>

      <NavigationButtons onBack={onBack} onNext={handleSubmit} isSubmit isLoading={isSubmitting} nextDisabled={cannotSubmit} />
      {cannotSubmit && (
        <p className="ml-auto mt-2 max-w-sm text-right text-xs font-medium text-amber-700">
          Submission is blocked until the {submissionIssues.length} required {submissionIssues.length === 1 ? 'item above is' : 'items above are'} completed.
        </p>
      )}
    </div>
  );
}

const hasEnteredDetails = value => Object.values(value || {}).some(item => String(item ?? '').trim());

function signatureSummary(acknowledged, signature, date) {
  return acknowledged
    ? `${signature || 'Signature missing'} · ${date || 'Date missing'}`
    : 'Acknowledgment required';
}

function ReviewEdit({ label, onEdit, className = '' }) {
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Edit ${label}`}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-brand-muted hover:bg-white hover:text-brand-hover ${className}`}
    >
      <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> Edit
    </button>
  );
}

function ReviewBlock({ title, children, onEdit = undefined }) {
  return (
    <div className="bg-brand-soft rounded-lg border border-brand-line p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="text-sm font-semibold text-brand">{title}</h4>
        {onEdit && <ReviewEdit label={title} onEdit={onEdit} />}
      </div>
      {children}
    </div>
  );
}

function ReviewRow({ label, value, onEdit = undefined }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <span className="text-xs text-brand-muted">{label}</span>
        <span className="min-w-0 break-words text-sm font-medium text-brand sm:max-w-[65%] sm:text-right">{value || '—'}</span>
      </div>
      {onEdit && <ReviewEdit label={label} onEdit={onEdit} className="self-start" />}
    </div>
  );
}
