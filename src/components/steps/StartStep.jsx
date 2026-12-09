import React, { useId, useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import {
  ArrowRight, ArrowLeft, Clock, ChevronDown,
  MapPin, Briefcase, Check
} from 'lucide-react';

const EMP_LABELS = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  temporary: 'Temporary',
  internship: 'Internship',
};

function CollapsibleCard({ title, children }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <div className="border-b border-brand-line last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(v => !v)}
        className="brand-label flex min-h-11 w-full scroll-mt-24 items-center justify-between gap-3 px-1 py-2 text-left hover:bg-brand-soft motion-safe:transition-colors"
      >
        <span>{title}</span>
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-brand-muted motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={contentId} hidden={!open} className="brand-support px-1 pb-3">
        {children}
      </div>
    </div>
  );
}

function JobPanel({ job }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <div className="border-b border-brand-line last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(v => !v)}
        className={`flex min-h-14 w-full scroll-mt-24 items-start justify-between gap-3 rounded-md px-3 py-3.5 text-left hover:bg-brand-soft motion-safe:transition-colors sm:px-4 ${open ? 'bg-brand-soft' : 'bg-white'}`}
      >
        <span className="min-w-0 flex-1 break-words">
          <span className="brand-group-title block text-wrap">{job.title}</span>
          <span className="brand-meta mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            {job.department && (
              <span className="flex min-w-0 items-center gap-1.5">
                <Briefcase aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {job.department}
              </span>
            )}
            {job.office && (
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {job.office}
              </span>
            )}
            {job.employmentType && (
              <span className="font-medium text-brand">
                {EMP_LABELS[job.employmentType] || job.employmentType}
              </span>
            )}
            {job.salaryMin && job.salaryMax && (
              <span className="tabular-nums">
                ${Number(job.salaryMin).toLocaleString()}–${Number(job.salaryMax).toLocaleString()}/yr
              </span>
            )}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 text-brand-muted motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <div id={contentId} hidden={!open} className="space-y-4 break-words px-3 pb-5 pt-4 sm:px-4">
          <p className="brand-meta">
            GEOLABS, INC. · Geotechnical Engineering and Drilling Services<br />
            94-429 Koaki Street, Suite 200 · Waipahu, Hawaii 96797<br />
            Telephone: (808) 841-5064 · hawaii@geolabs.net · Hawaii · California
          </p>

          {job.description && (
            <p className="brand-copy max-w-[70ch] whitespace-pre-line text-brand">{job.description}</p>
          )}

          {job.requiredQualifications && (
            <div>
              <h4 className="brand-group-title mb-1.5">Requirements</h4>
              <p className="brand-support max-w-[70ch] whitespace-pre-line">{job.requiredQualifications}</p>
            </div>
          )}

          {job.preferredQualifications && (
            <div>
              <h4 className="brand-group-title mb-1.5">Preferred Qualifications</h4>
              <p className="brand-support max-w-[70ch] whitespace-pre-line">{job.preferredQualifications}</p>
            </div>
          )}

          {job.applicationDeadline && (
            <p className="flex items-center gap-1.5 text-xs text-brand-muted">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> Application deadline: {new Date(job.applicationDeadline).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </p>
          )}

          <p className="border-t border-brand-line pt-3 text-xs leading-relaxed text-brand-muted">
            EQUAL OPPORTUNITY EMPLOYER: All qualified applicants and employees are treated fairly and without regard to race, color, religion, sex, or national origin, or other protected characteristics, in accordance with Title VII of the Civil Rights Act of 1964 and other applicable state and federal employment laws.
          </p>
      </div>
    </div>
  );
}

export default function StartStep({ onNext, requisition }) {
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  useEffect(() => {
    // Only load the job board list when there's no specific requisition
    if (!requisition) {
      appClient.entities.JobRequisition.filter({ status: 'published' }, '-publishedDate', 50)
        .then(j => { setJobs(j); setLoadingJobs(false); });
    } else {
      setLoadingJobs(false);
    }
  }, [requisition]);

  return (
    <div className="mx-auto max-w-5xl py-2 sm:py-4">
      <div className="grid items-start gap-5 border-b border-brand-line pb-6 sm:gap-8 sm:pb-8 lg:grid-cols-[minmax(0,1.8fr)_minmax(16rem,1fr)]">
        <div className="min-w-0">
          <h2 className="brand-page-title break-words">
            {requisition?.title || 'General Application'}
          </h2>
          <p className="brand-copy mt-3 max-w-[66ch]">
            {requisition
              ? 'Take the next step toward joining our employee-owned geotechnical engineering and drilling team.'
              : 'Interested in joining Geolabs, Inc. but do not see the right opening? Tell us about your experience and our HR team will consider where you may fit.'}
          </p>
          {requisition && (
            <div className="brand-support mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              {requisition.department && <span className="flex min-w-0 items-center gap-1.5"><Briefcase aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand" />{requisition.department}</span>}
              {requisition.office && <span className="flex min-w-0 items-center gap-1.5"><MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand" />{requisition.office}</span>}
              {requisition.employmentType && <span>{EMP_LABELS[requisition.employmentType] || requisition.employmentType}</span>}
            </div>
          )}
          <div className="mt-5 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-4">
            <button
              type="button"
              onClick={onNext}
              className="brand-control brand-control--primary inline-flex min-h-[52px] scroll-mt-24 items-center justify-center gap-2 px-4 py-2.5"
            >
              {requisition ? 'Begin Application' : 'Begin General Application'}
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            </button>
            {requisition && (
              <a href="/" className="brand-control brand-control--outline inline-flex scroll-mt-24 items-center justify-center gap-2 px-3">
                <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" /> Back to Jobs
              </a>
            )}
          </div>
        </div>

        <section className="rounded-lg border border-brand-line bg-brand-soft px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2 text-brand">
            <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
            <h3 className="brand-group-title">Before you begin</h3>
          </div>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-brand-muted">Estimated time</dt><dd className="font-semibold text-brand">15–20 minutes</dd></div>
            <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-brand-muted">Progress</dt><dd className="font-semibold text-brand">Saved automatically</dd></div>
            <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-brand-muted">Privacy</dt><dd className="font-semibold text-brand">Confidential</dd></div>
          </dl>
        </section>
      </div>

      <div className="grid items-start gap-6 pt-6 sm:gap-8 sm:pt-8 lg:grid-cols-[minmax(0,1.8fr)_minmax(16rem,1fr)]">
        <div className="min-w-0 space-y-6">
          {!requisition && (
            <section className="space-y-3">
              <div>
                <h3 className="brand-section-title">Current Openings</h3>
                <p className="brand-support mt-1">Expand each position to review responsibilities and requirements.</p>
              </div>
              {loadingJobs ? (
                <p role="status" className="rounded-lg border border-brand-line px-4 py-3 text-sm text-brand-muted">Loading open positions…</p>
              ) : jobs.length === 0 ? (
                <p className="rounded-lg border border-brand-line px-4 py-3 text-sm text-brand-muted">
                  No open positions at this time. Check back soon.
                </p>
              ) : (
                <div className="rounded-lg border border-brand-line">
                  {jobs.map(job => <JobPanel key={job.id} job={job} />)}
                </div>
              )}
            </section>
          )}

          <section>
            <h3 className="brand-section-title">Own a stake in the work you help build.</h3>
            <p className="brand-copy mt-2 max-w-[66ch]">
              Work alongside experienced engineers and field teams on infrastructure that matters, with the long-term benefits of employee ownership.
            </p>
            <ul className="mt-3 space-y-2">
              {['Hands-on field and lab experience', 'Opportunities to work with professional engineers', 'Competitive benefits and ESOP participation'].map(item => (
                <li key={item} className="flex items-start gap-2 text-sm leading-snug text-brand-muted">
                  <Check aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />{item}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="min-w-0 space-y-5 border-t border-brand-line pt-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <section>
            <h3 className="brand-group-title">Benefits include</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-brand-muted">
              {['Employee Stock Ownership Plan', 'Medical, dental, drug and vision', 'Paid time off and holidays', '401(k), life insurance and FSA'].map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="border-t border-brand-line pt-4">
            <h3 className="brand-group-title mb-1">Applicant information</h3>
            <CollapsibleCard title="Equal employment opportunity">
              Geolabs, Inc. provides equal employment opportunities without regard to any status protected by applicable federal, state, and local laws.
            </CollapsibleCard>
            <CollapsibleCard title="Accessibility & accommodations">
              Reasonable accommodations are available to qualified applicants. Contact the HR Department if assistance is needed during the application process.
            </CollapsibleCard>
          </section>
        </aside>
      </div>
    </div>
  );
}
