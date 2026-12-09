import React, { useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, Pencil, Users } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { ReqStatusBadge } from './Dashboard';
import { APPLICATION_STAGES, APPLICATION_STAGE_LABELS, displayApplicationStage } from '../../../shared/application-stages.js';

export default function JobDetail() {
  const { id } = useParams();
  const [req, setReq] = useState(null);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    Promise.all([
      appClient.entities.JobRequisition.filter({ id }),
      appClient.entities.Application.filter({ requisitionId: id, status: 'active', isDraft: false }, '-created_date', 500),
    ]).then(([reqs, applications]) => {
      setReq(reqs[0]);
      setApps(applications);
      setLoading(false);
    }).catch(() => { setError('This job opening could not be loaded.'); setLoading(false); });
  }, [id]);

  const handleStatusChange = async (newStatus) => {
    setUpdating(true);
    setError('');
    const now = new Date().toISOString();
    const history = [...(req.statusHistory || []), { status: newStatus, changedAt: now, changedBy: 'admin' }];
    const updates = { status: newStatus, statusHistory: history };
    if (newStatus === 'published') updates.publishedDate = now;
    if (newStatus === 'closed') updates.closedDate = now;
    try {
      const updated = await appClient.entities.JobRequisition.update(id, updates);
      if (!updated) throw new Error('Job not found');
      setReq(updated);
    } catch {
      setError('The opening status could not be changed. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <AdminLayout><div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-2 border-gray-200 border-t-brand rounded-full animate-spin" /></div></AdminLayout>;
  if (error && !req) return <AdminLayout><div className="mx-auto mt-20 max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm"><p className="text-sm font-bold text-red-700">{error}</p><button onClick={() => window.location.reload()} className="mt-3 text-xs font-bold text-brand-hover">Try again</button></div></AdminLayout>;
  if (!req) return <AdminLayout><p className="text-center py-16 text-gray-500">Requisition not found.</p></AdminLayout>;

  const stageCounts = Object.fromEntries(APPLICATION_STAGES.map(stage => [stage, 0]));
  for (const app of apps) stageCounts[displayApplicationStage(app.stage)] += 1;
  const applicationsUrl = `/admin/applications?requisitionId=${encodeURIComponent(id)}`;

  return (
    <AdminLayout>
      <div className="max-w-4xl mx-auto space-y-5">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">{error}</div>}
        {/* Header */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 md:grid-cols-[auto_minmax(0,1fr)_auto]">
          <Link to="/admin/jobs" aria-label="Back to job openings" className="brand-control min-w-11 text-brand-muted hover:bg-brand-soft hover:text-brand">
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="brand-page-title min-w-0 [overflow-wrap:anywhere]">{req.title}</h1>
              <ReqStatusBadge status={req.status} />
            </div>
            <div className="brand-support flex flex-wrap items-center gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
              <span>{req.department}</span>
              {req.office && <><span>·</span><span>{req.office}</span></>}
              <span>·</span>
              <span className="capitalize">{req.employmentType?.replace('_', ' ')}</span>
              {req.applicationDeadline && <><span>·</span><span>Deadline: {req.applicationDeadline}</span></>}
            </div>
          </div>
          <div className="col-start-2 flex flex-wrap gap-2 md:col-start-auto">
            <Link to={`/admin/jobs/${id}/edit`} className="brand-control brand-control--outline gap-2 px-3">
              <Pencil aria-hidden="true" className="h-4 w-4" /> Edit
            </Link>
            {['draft', 'pending_approval', 'approved'].includes(req.status) && (
              <button type="button" disabled={updating} onClick={() => handleStatusChange('published')} className="brand-control border-emerald-200 bg-emerald-50 px-3 text-emerald-800 hover:bg-emerald-100 disabled:opacity-60">Publish</button>
            )}
            {req.status === 'published' && (
              <button type="button" disabled={updating} onClick={() => handleStatusChange('paused')} className="brand-control border-yellow-200 bg-yellow-50 px-3 text-yellow-800 hover:bg-yellow-100 disabled:opacity-60">Pause</button>
            )}
            {req.status === 'paused' && (
              <button type="button" disabled={updating} onClick={() => handleStatusChange('published')} className="brand-control border-emerald-200 bg-emerald-50 px-3 text-emerald-800 hover:bg-emerald-100 disabled:opacity-60">Resume</button>
            )}
            {(req.status === 'published' || req.status === 'paused') && (
              <button type="button" disabled={updating} onClick={() => handleStatusChange('closed')} className="brand-control border-red-200 bg-red-50 px-3 text-red-700 hover:bg-red-100 disabled:opacity-60">Close</button>
            )}
          </div>
        </div>

        {/* Pipeline summary */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="brand-section-title">Application Pipeline — <span className="tabular-nums">{apps.length}</span> total</h2>
            <Link to={applicationsUrl} className="brand-control shrink-0 gap-1 px-0 text-brand hover:text-brand-hover">
              <Users aria-hidden="true" className="h-3.5 w-3.5" /> View All
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {APPLICATION_STAGES.map(stage => (
              <Link key={stage} to={`${applicationsUrl}&stage=${stage}`} className="text-center p-2 rounded-xl hover:bg-gray-50 transition-colors group">
                <div className="brand-section-title tabular-nums">{stageCounts[stage]}</div>
                <div className="brand-meta mt-0.5">{APPLICATION_STAGE_LABELS[stage]}</div>
              </Link>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Details */}
          <div className="lg:col-span-2 space-y-4">
            {req.description && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5">
                <h2 className="brand-section-title mb-3">Job Description</h2>
                <p className="brand-copy max-w-[70ch] whitespace-pre-line [overflow-wrap:anywhere]">{req.description}</p>
              </div>
            )}
            {req.requiredQualifications && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5">
                <h2 className="brand-section-title mb-3">Required Qualifications</h2>
                <p className="brand-copy max-w-[70ch] whitespace-pre-line [overflow-wrap:anywhere]">{req.requiredQualifications}</p>
              </div>
            )}
            {req.preferredQualifications && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5">
                <h2 className="brand-section-title mb-3">Preferred Qualifications</h2>
                <p className="brand-copy max-w-[70ch] whitespace-pre-line [overflow-wrap:anywhere]">{req.preferredQualifications}</p>
              </div>
            )}
            {(req.screeningQuestions || []).length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5">
                <h2 className="brand-section-title mb-3">Screening Questions</h2>
                <ol className="space-y-2">
                  {req.screeningQuestions.map((q, i) => (
                    <li key={i} className="brand-support flex items-start gap-2 [overflow-wrap:anywhere]">
                      <span className="brand-label shrink-0 tabular-nums">{i + 1}.</span>
                      <span>{q.question} {q.required && <span className="text-red-700">*</span>}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
              <h2 className="brand-group-title">Details</h2>
              <InfoRow label="Headcount" value={req.headcount || 1} />
              {req.salaryMin && req.salaryMax && (
                <InfoRow label="Salary Range" value={`$${Number(req.salaryMin).toLocaleString()} – $${Number(req.salaryMax).toLocaleString()}`} />
              )}
              {req.hiringManagerEmail && <InfoRow label="Hiring Manager" value={req.hiringManagerEmail} />}
              {req.recruiterEmail && <InfoRow label="Recruiter" value={req.recruiterEmail} />}
              {req.publishedDate && <InfoRow label="Published" value={new Date(req.publishedDate).toLocaleDateString()} />}
            </div>

            {req.internalNotes && (
              <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4">
                <h3 className="brand-group-title mb-1.5 text-amber-900">Internal Notes</h3>
                <p className="brand-support whitespace-pre-line [overflow-wrap:anywhere] text-amber-950">{req.internalNotes}</p>
              </div>
            )}

            {(req.statusHistory || []).length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-4">
                <h3 className="brand-group-title mb-3">Status History</h3>
                <div className="space-y-2">
                  {[...req.statusHistory].reverse().slice(0, 5).map((h, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-brand mt-1.5 flex-shrink-0" />
                      <div>
                        <div className="brand-label capitalize">{h.status.replace('_', ' ')}</div>
                        <div className="brand-meta tabular-nums">{new Date(h.changedAt).toLocaleDateString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-2 py-1.5 border-b border-gray-100 last:border-0">
      <span className="brand-meta shrink-0">{label}</span>
      <span className="brand-label min-w-0 text-right [overflow-wrap:anywhere]">{value}</span>
    </div>
  );
}
