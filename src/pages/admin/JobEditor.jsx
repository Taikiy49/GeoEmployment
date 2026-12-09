import React, { useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ChevronLeft, Plus, Trash2, Save, Send } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';

const DEPARTMENTS = ['Environmental', 'Engineering', 'Laboratory', 'Operations', 'Administrative', 'Management', 'Field Services', 'IT', 'Finance'];
const OFFICES = ['Waipahu, HI', 'Honolulu, HI', 'Hilo, HI', 'Remote', 'Other'];
const FIELD_CLASS = 'brand-field h-11 w-full min-w-0 px-3';
const TEXTAREA_CLASS = 'brand-field min-h-20 resize-y px-3 py-2.5';
const EMP_TYPES = [
  { value: 'full_time', label: 'Full Time' },
  { value: 'part_time', label: 'Part Time' },
  { value: 'contract', label: 'Contract' },
  { value: 'temporary', label: 'Temporary' },
  { value: 'internship', label: 'Internship' },
];

const EMPTY_FORM = {
  id: '', statusHistory: [], publishedDate: '',
  title: '', department: '', office: '', employmentType: 'full_time',
  description: '', requiredQualifications: '', preferredQualifications: '',
  salaryMin: '', salaryMax: '', applicationDeadline: '', headcount: 1,
  hiringManagerEmail: '', recruiterEmail: '', internalNotes: '',
  screeningQuestions: [], status: 'draft',
};

// Keep field components stable so typing does not remount the input and lose focus.
const Field = ({ label, required = false, children, hint = '' }) => (
  <label className="block">
    <span className="brand-label mb-1.5 block">
      {label}{required && <span className="ml-0.5 text-red-700">*</span>}
    </span>
    {children}
    {hint && <span className="brand-meta mt-1 block">{hint}</span>}
  </label>
);

const Select = ({ value, onChange, options, placeholder = '' }) => (
  <select
    value={value}
    onChange={e => onChange(e.target.value)}
    className={FIELD_CLASS}
  >
    {placeholder && <option value="">{placeholder}</option>}
    {options.map(o => <option key={o.value || o} value={o.value || o}>{o.label || o}</option>)}
  </select>
);

export default function JobEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id || id === 'new';

  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!isNew) {
      appClient.entities.JobRequisition.filter({ id }).then(([req]) => {
        if (!active) return;
        if (req) setForm({ ...EMPTY_FORM, ...req });
        else setError('This job opening could not be found. Return to Job Openings to choose another.');
        setLoading(false);
      }).catch(() => {
        if (!active) return;
        setError('This job opening could not be loaded. Please try again.');
        setLoading(false);
      });
    }
    return () => { active = false; };
  }, [id, isNew]);

  const update = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const addQuestion = () => {
    update('screeningQuestions', [
      ...(form.screeningQuestions || []),
      { question: '', type: 'text', required: false, choices: [] }
    ]);
  };

  const updateQuestion = (idx, field, value) => {
    const qs = [...(form.screeningQuestions || [])];
    qs[idx] = { ...qs[idx], [field]: value };
    update('screeningQuestions', qs);
  };

  const removeQuestion = (idx) => {
    const qs = [...(form.screeningQuestions || [])];
    qs.splice(idx, 1);
    update('screeningQuestions', qs);
  };

  const save = async (targetStatus = '') => {
    setSaving(true);
    setError('');
    const now = new Date().toISOString();
    const data = { ...form };
    if (isNew && !data.id) {
      data.id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? `job-${crypto.randomUUID()}`
        : `job-${Date.now()}`;
    }
    if (targetStatus) {
      const prevStatus = data.status;
      data.status = targetStatus;
      data.statusHistory = [
        ...(data.statusHistory || []),
        { status: targetStatus, changedAt: now, changedBy: 'admin', note: `Status changed from ${prevStatus} to ${targetStatus}` }
      ];
      if (targetStatus === 'published') data.publishedDate = now;
    }

    try {
      if (isNew) {
        const created = await appClient.entities.JobRequisition.create(data);
        navigate(`/admin/jobs/${created?.id || data.id}`);
      } else {
        await appClient.entities.JobRequisition.update(id, data);
        navigate(`/admin/jobs/${id}`);
      }
    } catch {
      setError('This job opening could not be saved. Please try again.');
    }
    setSaving(false);
  };

  if (loading) return <AdminLayout><div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-bronze/30 border-t-bronze rounded-full animate-spin" /></div></AdminLayout>;

  return (
    <AdminLayout>
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex items-center gap-3">
          <Link to="/admin/jobs" aria-label="Back to job openings" className="brand-control min-w-11 shrink-0 text-brand-muted hover:bg-brand-soft hover:text-brand">
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </Link>
          <h1 className="brand-page-title">{isNew ? 'New Job Opening' : 'Edit Job Opening'}</h1>
        </div>

        {/* Basic Info */}
        <section className="bg-white rounded-xl border border-brand-line shadow-sm p-5 space-y-4">
          <h2 className="brand-section-title border-b border-brand-line pb-3">Basic Information</h2>
          <Field label="Job Title" required>
            <input value={form.title} onChange={e => update('title', e.target.value)} placeholder="e.g., Environmental Scientist II" className={FIELD_CLASS} />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Department" required>
              <Select value={form.department} onChange={v => update('department', v)} options={DEPARTMENTS} placeholder="Select department" />
            </Field>
            <Field label="Office / Location">
              <Select value={form.office} onChange={v => update('office', v)} options={OFFICES} placeholder="Select office" />
            </Field>
            <Field label="Employment Type" required>
              <Select value={form.employmentType} onChange={v => update('employmentType', v)} options={EMP_TYPES} />
            </Field>
            <Field label="Number of Openings">
              <input type="number" value={form.headcount} onChange={e => update('headcount', parseInt(e.target.value) || 1)} min="1" className={FIELD_CLASS} />
            </Field>
            <Field label="Salary Min (Annual)">
              <input type="number" value={form.salaryMin} onChange={e => update('salaryMin', e.target.value)} placeholder="e.g., 55000" className={FIELD_CLASS} />
            </Field>
            <Field label="Salary Max (Annual)">
              <input type="number" value={form.salaryMax} onChange={e => update('salaryMax', e.target.value)} placeholder="e.g., 85000" className={FIELD_CLASS} />
            </Field>
            <Field label="Application Deadline">
              <input type="date" value={form.applicationDeadline} onChange={e => update('applicationDeadline', e.target.value)} className={FIELD_CLASS} />
            </Field>
          </div>
        </section>

        {/* Assignments */}
        <section className="bg-white rounded-xl border border-brand-line shadow-sm p-5 space-y-4">
          <h2 className="brand-section-title border-b border-brand-line pb-3">Team Assignments</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Hiring Manager Email">
              <input type="email" value={form.hiringManagerEmail} onChange={e => update('hiringManagerEmail', e.target.value)} placeholder="manager@geolabs.net" className={FIELD_CLASS} />
            </Field>
            <Field label="Recruiter Email">
              <input type="email" value={form.recruiterEmail} onChange={e => update('recruiterEmail', e.target.value)} placeholder="recruiter@geolabs.net" className={FIELD_CLASS} />
            </Field>
          </div>
        </section>

        {/* Description */}
        <section className="bg-white rounded-xl border border-brand-line shadow-sm p-5 space-y-4">
          <h2 className="brand-section-title border-b border-brand-line pb-3">Job Description</h2>
          <Field label="Job Description" required>
            <textarea value={form.description} onChange={e => update('description', e.target.value)} rows={6} placeholder="Describe the role, responsibilities, and team..." className={TEXTAREA_CLASS} />
          </Field>
          <Field label="Required Qualifications">
            <textarea value={form.requiredQualifications} onChange={e => update('requiredQualifications', e.target.value)} rows={4} placeholder="List required education, experience, certifications..." className={TEXTAREA_CLASS} />
          </Field>
          <Field label="Preferred Qualifications">
            <textarea value={form.preferredQualifications} onChange={e => update('preferredQualifications', e.target.value)} rows={3} placeholder="Nice-to-have qualifications..." className={TEXTAREA_CLASS} />
          </Field>
        </section>

        {/* Screening Questions */}
        <section className="bg-white rounded-xl border border-brand-line shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-line pb-3">
            <h2 className="brand-section-title">Screening Questions</h2>
            <button type="button" onClick={addQuestion} className="brand-control brand-control--outline gap-2 px-3">
              <Plus aria-hidden="true" className="h-4 w-4" /> Add Question
            </button>
          </div>
          {(form.screeningQuestions || []).length === 0 && (
            <p className="brand-support py-3 text-center">No screening questions. Add questions to pre-qualify applicants.</p>
          )}
          <div className="space-y-3">
            {(form.screeningQuestions || []).map((q, idx) => (
              <div key={idx} className="bg-brand-soft rounded-lg border border-brand-line p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <input
                      aria-label={`Screening question ${idx + 1}`}
                      value={q.question}
                      onChange={e => updateQuestion(idx, 'question', e.target.value)}
                      placeholder="Enter your screening question..."
                      className={FIELD_CLASS}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        aria-label={`Answer type for question ${idx + 1}`}
                        value={q.type}
                        onChange={e => updateQuestion(idx, 'type', e.target.value)}
                        className="brand-field h-11 max-w-full px-2"
                      >
                        <option value="text">Text Answer</option>
                        <option value="yes_no">Yes / No</option>
                        <option value="multiple_choice">Multiple Choice</option>
                      </select>
                      <label className="brand-label flex min-h-11 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={q.required || false}
                          onChange={e => updateQuestion(idx, 'required', e.target.checked)}
                          className="h-4 w-4 accent-brand"
                        />
                        Required
                      </label>
                    </div>
                    {q.type === 'multiple_choice' && (
                      <input
                        aria-label={`Choices for question ${idx + 1}`}
                        value={(q.choices || []).join(', ')}
                        onChange={e => updateQuestion(idx, 'choices', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                        placeholder="Choice 1, Choice 2, Choice 3"
                        className={FIELD_CLASS}
                      />
                    )}
                  </div>
                  <button type="button" aria-label={`Remove question ${idx + 1}`} onClick={() => removeQuestion(idx)} className="brand-control min-w-11 shrink-0 text-brand-muted hover:bg-red-50 hover:text-red-700">
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Internal Notes */}
        <section className="bg-white rounded-xl border border-brand-line shadow-sm p-5 space-y-4">
          <h2 className="brand-section-title border-b border-brand-line pb-3">Internal Notes</h2>
          <Field label="Notes (not visible to applicants)" hint="Budget notes, hiring context, sourcing strategy, etc.">
            <textarea value={form.internalNotes} onChange={e => update('internalNotes', e.target.value)} rows={3} className={TEXTAREA_CLASS} />
          </Field>
        </section>

        {/* Actions */}
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">{error}</div>}
        <div className="flex flex-col-reverse items-stretch justify-between gap-3 pt-2 sm:flex-row sm:items-center">
          <Link to="/admin/jobs" className="brand-control brand-control--outline px-4">
            Cancel
          </Link>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => save()} disabled={saving} className="brand-control brand-control--outline flex-1 gap-2 px-4 disabled:opacity-60 sm:flex-none">
              <Save aria-hidden="true" className="h-4 w-4" /> Save Draft
            </button>
            <button
              type="button"
              onClick={() => save('published')}
              disabled={saving || !form.title || !form.department || !form.description}
              className="brand-control brand-control--primary flex-1 gap-2 px-4 disabled:opacity-60 sm:flex-none"
            >
              {saving ? <div aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white motion-safe:animate-spin" /> : <Send aria-hidden="true" className="h-4 w-4" />}
              Publish Opening
            </button>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
