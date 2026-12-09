import React, { useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ChevronRight, RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import DeliveryStatus from '../../components/admin/DeliveryStatus';
import { StageBadge } from './Dashboard';
import { APPLICATION_STAGES, APPLICATION_STAGE_LABELS, displayApplicationStage } from '../../../shared/application-stages.js';

const STAGE_FILTERS = ['all', ...APPLICATION_STAGES];

export default function ApplicationsList() {
  const [apps, setApps] = useState([]);
  const [reqs, setReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [error, setError] = useState('');
  const stageParam = searchParams.get('stage');
  const stageFilter = !stageParam || stageParam === 'all' ? 'all' : displayApplicationStage(stageParam);
  const jobFilter = searchParams.get('requisitionId') || 'all';

  function setFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value === 'all') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  }

  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([
      appClient.entities.Application.filter({ status: 'active', isDraft: false }, '-created_date', 500),
      appClient.entities.JobRequisition.list('-created_date', 200),
    ]).then(([a, r]) => {
      setApps(a);
      setReqs(r);
      setLoading(false);
    }).catch(() => { setError('Applications could not be loaded. Please try again.'); setLoading(false); });
  }, []);

  const query = search.trim().toLowerCase();
  const matchingJobAndSearch = apps.filter(app => {
    const matchJob = jobFilter === 'all' || app.requisitionId === jobFilter;
    const matchSearch = !query ||
      `${app.firstName} ${app.lastName}`.toLowerCase().includes(query) ||
      app.email?.toLowerCase().includes(query) ||
      app.positionAppliedFor?.toLowerCase().includes(query) ||
      app.requisitionTitle?.toLowerCase().includes(query);
    return matchJob && matchSearch;
  });
  const stageCounts = Object.fromEntries(APPLICATION_STAGES.map(stage => [stage, 0]));
  for (const app of matchingJobAndSearch) stageCounts[displayApplicationStage(app.stage)] += 1;
  const filtered = stageFilter === 'all'
    ? matchingJobAndSearch
    : matchingJobAndSearch.filter(app => displayApplicationStage(app.stage) === stageFilter);

  const reqMap = reqs.reduce((acc, r) => { acc[r.id] = r; return acc; }, {});

  return (
    <AdminLayout>
      <h1 className="sr-only">Applications</h1>
      <div className="space-y-5">
        {/* Filters */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12.5rem,auto)_auto]">
            <div className="relative col-span-2 min-w-0 sm:col-span-1">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-muted" />
              <input
                type="search"
                name="application-search"
                aria-label="Search applications"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search name, email, position…"
                className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-3 text-base text-gray-900 placeholder:text-brand-muted sm:text-sm"
              />
            </div>
            <select
              aria-label="Filter by job"
              value={jobFilter}
              onChange={e => setFilter('requisitionId', e.target.value)}
              className="h-11 min-w-0 max-w-full truncate rounded-xl border border-gray-200 bg-white px-3 text-base text-gray-900 sm:max-w-xs sm:text-sm"
            >
              <option value="all">All Jobs</option>
              {reqs.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
            <button type="button" onClick={() => window.location.reload()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-600 hover:border-gray-300 hover:text-gray-900">
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
          <div role="group" aria-label="Filter by application stage" className="flex gap-1.5 flex-wrap">
            {STAGE_FILTERS.map(s => (
              <button
                key={s}
                type="button"
                aria-pressed={stageFilter === s}
                onClick={() => setFilter('stage', s)}
                className={`min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors motion-reduce:transition-none sm:px-3 ${
                  stageFilter === s
                    ? 'bg-brand/10 text-brand-hover border-brand/30'
                    : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300 hover:text-gray-900'
                }`}
              >
                {s === 'all' ? 'All Stages' : APPLICATION_STAGE_LABELS[s]}
                {s !== 'all' && !loading && !error && ` (${stageCounts[s]})`}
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
            <div className="py-14 text-center"><p className="text-sm font-semibold text-red-700">{error}</p><button onClick={() => window.location.reload()} className="mt-3 text-xs font-semibold text-brand-hover">Try again</button></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-sm text-gray-500">No applications match your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th className="text-left px-5 py-3.5 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Applicant</th>
                    <th className="text-left px-5 py-3.5 text-[10px] font-bold text-gray-500 uppercase tracking-widest hidden sm:table-cell">Position</th>
                    <th className="text-left px-5 py-3.5 text-[10px] font-bold text-gray-500 uppercase tracking-widest">Stage</th>
                    <th className="text-left px-5 py-3.5 text-[10px] font-bold text-gray-500 uppercase tracking-widest hidden md:table-cell">Applied</th>
                    <th className="text-left px-5 py-3.5 text-[10px] font-bold text-gray-500 uppercase tracking-widest hidden lg:table-cell">Recruiter</th>
                    <th className="text-right px-5 py-3.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(app => (
                    <tr key={app.id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-7 h-7 rounded-full bg-brand/10 border border-brand/20 flex items-center justify-center flex-shrink-0">
                            <span className="text-[10px] font-bold text-brand-hover">{app.firstName?.[0]?.toUpperCase()}</span>
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900 text-sm">{app.firstName} {app.lastName}</div>
                            <div className="text-[10px] text-gray-400">{app.email}</div>
                            <DeliveryStatus application={app} compact />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 hidden sm:table-cell">
                        <div className="text-sm text-gray-700">{app.requisitionTitle || app.positionAppliedFor || '—'}</div>
                        <div className="text-[10px] text-gray-400">{reqMap[app.requisitionId]?.department || ''}</div>
                      </td>
                      <td className="px-5 py-4"><StageBadge stage={app.stage} /></td>
                      <td className="px-5 py-4 hidden md:table-cell text-xs text-gray-500">
                        {app.submittedAt ? new Date(app.submittedAt).toLocaleDateString() : new Date(app.created_date).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-4 hidden lg:table-cell text-xs text-gray-500">
                        {app.assignedRecruiterEmail || '—'}
                      </td>
                      <td className="px-5 py-4">
                        <Link
                          to={`/admin/applications/${app.id}`}
                          className="flex items-center gap-1 text-xs text-brand-hover hover:text-brand justify-end font-semibold transition-colors"
                        >
                          Review <ChevronRight className="w-3 h-3" />
                        </Link>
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
