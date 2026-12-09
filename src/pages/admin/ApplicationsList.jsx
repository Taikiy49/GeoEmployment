import React, { useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import DeliveryStatus from '../../components/admin/DeliveryStatus';
import SearchField from '../../components/app/SearchField';
import { StageBadge } from './Dashboard';
import { APPLICATION_STAGES, APPLICATION_STAGE_LABELS, displayApplicationStage } from '../../../shared/application-stages.js';

const STAGE_FILTERS = ['all', ...APPLICATION_STAGES];
const COLUMN_HEADING = 'brand-meta px-3 py-3 text-left font-semibold sm:px-5';
const TABLE_CELL = 'px-3 py-3 sm:px-5 sm:py-4';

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
            <SearchField
              name="application-search"
              label="Search applications"
              value={search}
              onChange={setSearch}
              placeholder="Search name, email, position…"
              className="col-span-2 sm:col-span-1"
            />
            <select
              aria-label="Filter by job"
              value={jobFilter}
              onChange={e => setFilter('requisitionId', e.target.value)}
              className="brand-field h-11 min-w-0 max-w-full truncate px-3 sm:max-w-xs"
            >
              <option value="all">All Jobs</option>
              {reqs.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
            <button type="button" onClick={() => window.location.reload()} className="brand-control brand-control--outline gap-2 px-3">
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
                className="brand-control brand-control--outline px-2 py-2 text-xs sm:px-3 sm:text-sm"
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
              <p className="brand-copy">No applications match your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th scope="col" className={COLUMN_HEADING}>Applicant</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden sm:table-cell`}>Position</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden min-[480px]:table-cell`}>Stage</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden md:table-cell`}>Applied</th>
                    <th scope="col" className={`${COLUMN_HEADING} hidden lg:table-cell`}>Recruiter</th>
                    <th scope="col" className={COLUMN_HEADING}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(app => (
                    <tr key={app.id} className="hover:bg-gray-50 transition-colors group">
                      <td className={TABLE_CELL}>
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-brand/20 bg-brand/10 sm:flex">
                            <span className="text-[10px] font-bold text-brand-hover">{app.firstName?.[0]?.toUpperCase()}</span>
                          </div>
                          <div className="min-w-0 [overflow-wrap:anywhere]">
                            <div className="brand-label">{app.firstName} {app.lastName}</div>
                            <div className="brand-meta">{app.email}</div>
                            <DeliveryStatus application={app} compact />
                            <div className="mt-1 min-[480px]:hidden">
                              <span className="sr-only">Stage: </span><StageBadge stage={app.stage} />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className={`${TABLE_CELL} hidden [overflow-wrap:anywhere] sm:table-cell`}>
                        <div className="brand-support text-brand">{app.requisitionTitle || app.positionAppliedFor || '—'}</div>
                        <div className="brand-meta">{reqMap[app.requisitionId]?.department || ''}</div>
                      </td>
                      <td className={`${TABLE_CELL} hidden min-[480px]:table-cell`}><StageBadge stage={app.stage} /></td>
                      <td className={`${TABLE_CELL} brand-meta hidden tabular-nums md:table-cell`}>
                        {app.submittedAt ? new Date(app.submittedAt).toLocaleDateString() : new Date(app.created_date).toLocaleDateString()}
                      </td>
                      <td className={`${TABLE_CELL} brand-meta hidden [overflow-wrap:anywhere] lg:table-cell`}>
                        {app.assignedRecruiterEmail || '—'}
                      </td>
                      <td className={`${TABLE_CELL} text-right`}>
                        <Link
                          to={`/admin/applications/${app.id}`}
                          className="brand-control gap-1 whitespace-nowrap px-0 text-brand hover:text-brand-hover"
                        >
                          Review <ChevronRight aria-hidden="true" className="h-3 w-3" />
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
