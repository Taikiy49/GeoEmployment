import React, { useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import { Link } from 'react-router-dom';
import { Plus, Eye, Pencil, Briefcase, RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import SearchField from '../../components/app/SearchField';
import { ReqStatusBadge } from './Dashboard';

const STATUS_FILTERS = ['all', 'draft', 'published', 'paused', 'closed'];
const COLUMN_HEADING = 'brand-meta px-3 py-3 text-left font-semibold sm:px-5';
const TABLE_CELL = 'px-3 py-3 sm:px-5 sm:py-4';

export default function JobsList() {
  const [reqs, setReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    appClient.entities.JobRequisition.list('-created_date', 200).then(r => {
      setReqs(r);
      setLoading(false);
    }).catch(() => { setError('Job openings could not be loaded. Please try again.'); setLoading(false); });
  };

  useEffect(() => { load(); }, []);

  const filtered = reqs.filter(r => {
    const matchStatus = statusFilter === 'all' || r.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q || r.title?.toLowerCase().includes(q) || r.department?.toLowerCase().includes(q) || r.office?.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const handleStatusChange = async (req, newStatus) => {
    setError('');
    const now = new Date().toISOString();
    const history = [...(req.statusHistory || []), { status: newStatus, changedAt: now, changedBy: 'admin' }];
    const updates = { status: newStatus, statusHistory: history };
    if (newStatus === 'published') updates.publishedDate = now;
    if (newStatus === 'closed') updates.closedDate = now;
    try {
      await appClient.entities.JobRequisition.update(req.id, updates);
      load();
    } catch {
      setError('The opening status could not be changed. Please try again.');
    }
  };

  return (
    <AdminLayout>
      <h1 className="sr-only">Job Openings</h1>
      <div className="space-y-5">
        {/* Filters */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchField
              name="opening-search"
              label="Search job openings"
              value={search}
              onChange={setSearch}
              placeholder="Search openings…"
              className="flex-[1_1_12.5rem]"
            />
            <Link to="/admin/jobs/new" className="brand-control brand-control--primary shrink-0 gap-2 px-3 sm:px-4">
              <Plus aria-hidden="true" className="w-4 h-4" /> New Opening
            </Link>
          </div>
          <div role="group" aria-label="Filter job openings by status" className="flex gap-1.5 flex-wrap">
            {STATUS_FILTERS.map(s => (
              <button
                key={s}
                type="button"
                aria-pressed={statusFilter === s}
                onClick={() => setStatusFilter(s)}
                className="brand-control brand-control--outline px-3 py-2 text-xs capitalize sm:text-sm"
              >
                {s === 'all' ? 'All' : s.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <div className="w-7 h-7 border-2 border-gray-200 border-t-brand rounded-full animate-spin" />
            </div>
          ) : error ? (
            <div className="py-14 text-center"><p className="text-sm font-semibold text-red-700">{error}</p><button onClick={load} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-hover"><RefreshCw className="h-3.5 w-3.5" />Try again</button></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
                <Briefcase className="w-7 h-7 text-gray-400" />
              </div>
              <p className="brand-copy">No requisitions found.</p>
              <Link to="/admin/jobs/new" className="brand-control brand-control--outline mt-3 px-3">Create your first requisition</Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th scope="col" className={COLUMN_HEADING}>Title</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden sm:table-cell`}>Department</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden md:table-cell`}>Type</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden min-[480px]:table-cell`}>Status</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden lg:table-cell`}>Deadline</th>
                    <th scope="col" className={`${COLUMN_HEADING} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(req => (
                    <tr key={req.id} className="hover:bg-gray-50 transition-colors group">
                      <td className={`${TABLE_CELL} w-full [overflow-wrap:anywhere] sm:w-auto`}>
                        <Link to={`/admin/jobs/${req.id}`} className="brand-label hover:underline">
                          {req.title}
                        </Link>
                        <div className="brand-meta mt-0.5">{req.office || '—'}</div>
                        <div className="mt-1 min-[480px]:hidden">
                          <span className="sr-only">Status: </span><ReqStatusBadge status={req.status} />
                        </div>
                      </td>
                      <td className={`${TABLE_CELL} brand-support hidden [overflow-wrap:anywhere] sm:table-cell`}>{req.department}</td>
                      <td className={`${TABLE_CELL} brand-support hidden capitalize md:table-cell`}>{req.employmentType?.replace('_', ' ') || '—'}</td>
                      <td className={`${TABLE_CELL} hidden min-[480px]:table-cell`}><ReqStatusBadge status={req.status} /></td>
                      <td className={`${TABLE_CELL} brand-meta hidden tabular-nums lg:table-cell`}>{req.applicationDeadline || '—'}</td>
                      <td className={TABLE_CELL}>
                        <div className="grid min-w-[5.75rem] grid-cols-2 items-center justify-end gap-1 sm:flex sm:min-w-0">
                          {req.status === 'draft' && (
                            <button type="button" onClick={() => handleStatusChange(req, 'published')} className="brand-control col-span-2 border border-emerald-200 bg-emerald-50 px-2 text-xs text-emerald-800 hover:bg-emerald-100">Publish</button>
                          )}
                          {req.status === 'published' && (
                            <button type="button" onClick={() => handleStatusChange(req, 'paused')} className="brand-control col-span-2 border border-yellow-200 bg-yellow-50 px-2 text-xs text-yellow-800 hover:bg-yellow-100">Pause</button>
                          )}
                          {req.status === 'paused' && (
                            <button type="button" onClick={() => handleStatusChange(req, 'published')} className="brand-control col-span-2 border border-emerald-200 bg-emerald-50 px-2 text-xs text-emerald-800 hover:bg-emerald-100">Resume</button>
                          )}
                          <Link to={`/admin/jobs/${req.id}`} aria-label={`View ${req.title}`} className="brand-control min-w-11 px-0 text-brand-muted hover:bg-brand-soft hover:text-brand">
                            <Eye aria-hidden="true" className="h-4 w-4" />
                          </Link>
                          <Link to={`/admin/jobs/${req.id}/edit`} aria-label={`Edit ${req.title}`} className="brand-control min-w-11 px-0 text-brand-muted hover:bg-brand-soft hover:text-brand">
                            <Pencil aria-hidden="true" className="h-4 w-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
