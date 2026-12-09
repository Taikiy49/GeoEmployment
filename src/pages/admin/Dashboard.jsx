import React, { useState, useEffect } from 'react';
import { appClient } from '@/api/localClient';
import { Link } from 'react-router-dom';
import { Briefcase, Users, TrendingUp, ChevronRight, ClipboardCheck, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import AdminLayout from '../../components/admin/AdminLayout';
import { APPLICATION_STAGES, APPLICATION_STAGE_LABELS, displayApplicationStage } from '../../../shared/application-stages.js';

const STAGE_COLORS = {
  applied: '#3b82f6', hired: '#22c55e', rejected: '#ef4444',
};

export default function Dashboard() {
  const [apps, setApps] = useState([]);
  const [reqs, setReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      appClient.entities.Application.filter({ status: 'active', isDraft: false }, '-created_date', 500),
      appClient.entities.JobRequisition.list('-created_date', 100),
    ]).then(([a, r]) => {
      setApps(a);
      setReqs(r);
      setLoading(false);
    }).catch(() => { setError('The hiring overview could not be loaded.'); setLoading(false); });
  }, []);

  const stageCounts = Object.fromEntries(APPLICATION_STAGES.map(stage => [stage, 0]));
  for (const app of apps) stageCounts[displayApplicationStage(app.stage)] += 1;

  const activeReqs = reqs.filter(r => r.status === 'published').length;
  const awaitingReview = stageCounts.applied;
  const thisWeek = apps.filter(a => {
    const d = new Date(a.submittedAt || a.created_date);
    const age = Date.now() - d.getTime();
    return age >= 0 && age < 7 * 24 * 60 * 60 * 1000;
  }).length;

  const recentApps = [...apps].sort((a, b) =>
    new Date(b.submittedAt || b.created_date).getTime() - new Date(a.submittedAt || a.created_date).getTime()
  ).slice(0, 8);

  if (loading) return (
    <AdminLayout>
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-gray-200 border-t-brand rounded-full animate-spin" />
      </div>
    </AdminLayout>
  );
  if (error) return <AdminLayout><div className="mx-auto mt-20 max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm"><p className="text-sm font-bold text-red-700">{error}</p><button onClick={() => window.location.reload()} className="mt-3 text-xs font-bold text-brand-hover">Try again</button></div></AdminLayout>;

  return (
    <AdminLayout>
      <h1 className="sr-only">Hiring Overview</h1>
      <div className="space-y-6">
        {/* KPI cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Active Applications', value: apps.length, icon: Users, color: '#3b82f6', bg: 'rgba(59,130,246,0.08)' },
            { label: 'Open Positions', value: activeReqs, icon: Briefcase, color: '#A65F2A', bg: 'rgba(245,196,0,0.08)' },
            { label: 'New This Week', value: thisWeek, icon: TrendingUp, color: '#22c55e', bg: 'rgba(34,197,94,0.08)' },
            { label: 'Awaiting Review', value: awaitingReview, icon: ClipboardCheck, color: '#f97316', bg: 'rgba(249,115,22,0.08)' },
          ].map((kpi, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08, duration: 0.4 }}
              className="bg-white rounded-2xl border border-gray-200 p-5 hover:border-gray-300 hover:shadow-sm transition-[color,background-color,border-color,box-shadow,transform] group"
            >
              <div className="flex items-start justify-between mb-4">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: kpi.bg, border: `1px solid ${kpi.color}20` }}
                >
                  <kpi.icon className="w-5 h-5" style={{ color: kpi.color }} />
                </div>
                <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
              </div>
              <div className="brand-page-title mb-1 tabular-nums">{kpi.value}</div>
              <div className="brand-support">{kpi.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Pipeline */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.4 }}
          className="bg-white rounded-2xl border border-gray-200 p-6"
        >
          <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Zap aria-hidden="true" className="h-4 w-4 text-brand" />
            <h2 className="brand-section-title">Hiring Pipeline</h2>
            <span className="brand-meta sm:ml-auto">{apps.length} total candidates</span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {APPLICATION_STAGES.map((stage, i) => {
              const count = stageCounts[stage];
              const pct = apps.length ? (count / apps.length) * 100 : 0;
              return (
                <motion.div
                  key={stage}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4 + i * 0.05 }}
                  className="text-center"
                >
                  <div className="brand-section-title mb-0.5 tabular-nums">{count}</div>
                  <div className="brand-meta mb-2">{APPLICATION_STAGE_LABELS[stage]}</div>
                  <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ delay: 0.6 + i * 0.1, duration: 0.8, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{ background: STAGE_COLORS[stage] }}
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Recent Applications */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5, duration: 0.4 }}
            className="bg-white rounded-2xl border border-gray-200 p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="brand-section-title">Recent Applications</h2>
              <Link to="/admin/applications" className="brand-control shrink-0 gap-0.5 px-0 text-brand hover:text-brand-hover">
                View all <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="space-y-1">
              {recentApps.map((app, idx) => (
                <Link
                  key={app.id}
                  to={`/admin/applications/${app.id}`}
                  className="group flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-brand-soft sm:px-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-brand/10 border border-brand/20 flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-brand-hover">{app.firstName?.[0]?.toUpperCase()}</span>
                    </div>
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <div className="brand-label">{app.firstName} {app.lastName}</div>
                      <div className="brand-meta">{app.positionAppliedFor || app.requisitionTitle || '—'}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StageBadge stage={app.stage} />
                    <ChevronRight className="w-3 h-3 text-gray-300 group-hover:text-brand transition-colors" />
                  </div>
                </Link>
              ))}
              {recentApps.length === 0 && <p className="brand-support py-8 text-center">No applications yet.</p>}
            </div>
          </motion.div>

          {/* Job Requisitions */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5, duration: 0.4 }}
            className="bg-white rounded-2xl border border-gray-200 p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="brand-section-title">Job Openings</h2>
              <Link to="/admin/jobs" className="brand-control shrink-0 gap-0.5 px-0 text-brand hover:text-brand-hover">
                Manage <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="space-y-1">
              {reqs.slice(0, 8).map(req => {
                const count = apps.filter(a => a.requisitionId === req.id).length;
                return (
                  <Link
                    key={req.id}
                    to={`/admin/jobs/${req.id}`}
                    className="group flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-brand-soft sm:px-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                        <Briefcase className="w-3.5 h-3.5 text-gray-400" />
                      </div>
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <div className="brand-label">{req.title}</div>
                        <div className="brand-meta">{req.department} · {req.office || '—'}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 xl:flex-row xl:items-center xl:gap-2">
                      <span className="brand-meta tabular-nums">{count} applicant{count !== 1 ? 's' : ''}</span>
                      <ReqStatusBadge status={req.status} />
                    </div>
                  </Link>
                );
              })}
              {reqs.length === 0 && <p className="brand-support py-8 text-center">No requisitions yet.</p>}
            </div>
          </motion.div>
        </div>
      </div>
    </AdminLayout>
  );
}

export function StageBadge({ stage }) {
  const map = {
    applied: 'bg-blue-50 text-blue-700 border-blue-200',
    hired: 'bg-green-50 text-green-700 border-green-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
  };
  const currentStage = displayApplicationStage(stage);
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${map[currentStage]}`}>
      {APPLICATION_STAGE_LABELS[currentStage]}
    </span>
  );
}

export function ReqStatusBadge({ status }) {
  const map = {
    draft: 'bg-gray-100 text-gray-500 border-gray-200',
    pending_approval: 'bg-amber-50 text-amber-800 border-amber-200',
    approved: 'bg-blue-50 text-blue-700 border-blue-200',
    published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    paused: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    closed: 'bg-red-50 text-red-700 border-red-200',
    archived: 'bg-brand-soft text-brand-muted border-brand-line',
  };
  const labels = {
    draft: 'Draft', pending_approval: 'Pending', approved: 'Approved',
    published: 'Published', paused: 'Paused', closed: 'Closed', archived: 'Archived'
  };
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${map[status] || 'bg-brand-soft text-brand-muted border-brand-line'}`}>
      {labels[status] || status}
    </span>
  );
}
