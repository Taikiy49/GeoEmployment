import React, { useState, useEffect, useRef } from 'react';
import { appClient } from '@/api/localClient';
import { useParams, Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, FileText, Lock, MessageSquare, Clock, ExternalLink, Send, Shield, Download } from 'lucide-react';
import { motion } from 'framer-motion';
import * as Dialog from '@radix-ui/react-dialog';
import AdminLayout from '../../components/admin/AdminLayout';
import DeliveryStatus from '../../components/admin/DeliveryStatus';
import { StageBadge } from './Dashboard';
import { normalizeCanPerformDuties } from '../../../shared/application-documents.js';
import { hasEducationDetails } from '../../../shared/education.js';
import { APPLICATION_STAGES, APPLICATION_STAGE_LABELS, displayApplicationStage, REJECTION_REASON_LIMIT } from '../../../shared/application-stages.js';

const HISTORY_STAGE_LABELS = {
  ...APPLICATION_STAGE_LABELS,
  under_review: 'Under Review', phone_screen: 'Phone Screen',
  interview: 'Interview', offer: 'Offer', withdrawn: 'Withdrawn',
};

const veteranStatusLabel = value => ({
  protected: 'I identify as one or more of the following classifications of protected veterans',
  notProtected: 'I am not a protected veteran',
  noAnswer: 'I do not wish to self-identify',
})[value] || value || '—';

export default function ApplicationDetail() {
  const { id } = useParams();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [newNote, setNewNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [notes, setNotes] = useState([]);
  const [showEEO, setShowEEO] = useState(false);
  const [user, setUser] = useState(null);
  const [confirmStage, setConfirmStage] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [stageError, setStageError] = useState('');
  const [actionError, setActionError] = useState('');
  const [updatingStage, setUpdatingStage] = useState(false);
  const stageTrigger = useRef(null);
  const cancelStageButton = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setApp(null);
    Promise.all([
      appClient.entities.Application.filter({ id }),
      appClient.auth.me(),
    ]).then(([apps, u]) => {
      if (!active) return;
      if (apps[0]) {
        setApp(apps[0]);
        setNotes(apps[0].recruiterNotes || []);
      }
      setUser(u);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setActionError('The application could not be loaded. Please refresh and try again.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  const closeStageDialog = () => {
    setConfirmStage(null);
    setRejectionReason('');
    setStageError('');
  };

  const handleStageChangeConfirmed = async (event) => {
    event.preventDefault();
    if (!confirmStage || updatingStage) return;
    setUpdatingStage(true);
    setStageError('');
    try {
      const reason = rejectionReason.trim();
      const updated = await appClient.entities.Application.update(id, {
        stage: confirmStage,
        ...(confirmStage === 'rejected' && reason ? { rejectionReason: reason } : {}),
      });
      if (!updated) throw new Error('Application not found');
      setApp(updated);
      closeStageDialog();
    } catch {
      setStageError('The status could not be saved. Please try again.');
    } finally {
      setUpdatingStage(false);
    }
  };

  const handleStageChange = (event, newStage) => {
    if (newStage === displayApplicationStage(app.stage)) return;
    stageTrigger.current = event.currentTarget;
    setConfirmStage(newStage);
  };

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setSavingNote(true);
    const now = new Date().toISOString();
    const note = {
      note: newNote.trim(),
      authorEmail: user?.email || 'admin',
      authorName: user?.full_name || 'Admin',
      createdAt: now,
      isPrivate: false,
    };
    const updatedNotes = [...notes, note];
    const auditTrail = [...(app.auditTrail || []), {
      action: 'Note added', performedBy: user?.email || 'admin',
      performedAt: now, details: 'Recruiter note added'
    }];
    setActionError('');
    try {
      const updated = await appClient.entities.Application.update(id, { recruiterNotes: updatedNotes, auditTrail });
      setApp(updated);
      setNotes(updatedNotes);
      setNewNote('');
    } catch {
      setActionError('The recruiter note could not be saved. Please try again.');
    } finally {
      setSavingNote(false);
    }
  };

  const formData = app?.applicationData || {};
  const education = (Array.isArray(formData.education) ? formData.education : []).filter(hasEducationDetails);

  if (loading) return <AdminLayout><div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-bronze/30 border-t-bronze rounded-full animate-spin" /></div></AdminLayout>;
  if (!app) return <AdminLayout><p role="status" className="text-center py-16 text-brand-muted">{actionError || 'Application not found.'}</p></AdminLayout>;

  const currentStage = displayApplicationStage(app.stage);

  return (
    <AdminLayout>
      <div className="max-w-5xl mx-auto space-y-5">
        {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">{actionError}</div>}
        <DeliveryStatus application={app} />
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex items-start gap-3"
        >
          <Link to="/admin/applications" aria-label="Back to applications" className="brand-control min-w-11 shrink-0 text-brand-muted hover:bg-brand-soft hover:text-brand">
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="brand-page-title min-w-0 [overflow-wrap:anywhere]">{app.firstName} {app.lastName}</h1>
              <StageBadge stage={app.stage} />
            </div>
            <div className="brand-support mt-1 [overflow-wrap:anywhere]">
              {app.email} · Applied {new Date(app.submittedAt || app.created_date).toLocaleDateString()} · {app.requisitionTitle || app.positionAppliedFor || 'Position TBD'}
            </div>
          </div>
        </motion.div>

        {/* Stage pipeline */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="bg-white rounded-xl border border-brand-line shadow-sm p-5"
        >
          <h2 id="candidate-status-heading" className="brand-section-title mb-3">Move Candidate</h2>
          <div role="group" aria-labelledby="candidate-status-heading" className="flex flex-wrap gap-2">
            {APPLICATION_STAGES.map((stage) => (
              <button
                key={stage}
                type="button"
                aria-pressed={currentStage === stage}
                aria-haspopup={currentStage === stage ? undefined : 'dialog'}
                onClick={(event) => handleStageChange(event, stage)}
                className={`brand-control px-4 ${
                  currentStage === stage
                    ? 'brand-control--primary cursor-default'
                    : stage === 'rejected'
                      ? 'bg-white text-red-700 border-red-200 hover:bg-red-50'
                      : 'brand-control--outline'
                }`}
              >
                {APPLICATION_STAGE_LABELS[stage]}
              </button>
            ))}
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Main content */}
          <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ staggerChildren: 0.1, delayChildren: 0.2 }}
          className="lg:col-span-2 space-y-4"
        >
            {/* Personal info */}
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <DataSection title="Contact Information">
              <div className="grid grid-cols-2 gap-3">
                <DataRow label="Name" value={`${app.firstName} ${app.lastName}`} />
                <DataRow label="Email" value={app.email} />
                <DataRow label="Phone" value={formData.phone || app.phone || '—'} />
                <DataRow label="Cell" value={formData.cell || '—'} />
                <DataRow label="Address" value={[formData.address, formData.city, formData.state, formData.zip].filter(Boolean).join(', ')} />
              </div>
            </DataSection>
            </motion.div>

            {/* Application */}
            <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.05 }}>
              <DataSection title="Application Details">
              <div className="grid grid-cols-2 gap-3">
                <DataRow label="Position" value={app.positionAppliedFor || app.requisitionTitle || '—'} />
                <DataRow label="Available Start Date" value={formData.availableStartDate || '—'} />
                <DataRow label="Referred By" value={formData.referredBy || '—'} />
                <DataRow label="Knows Geolabs, Inc. Employee?" value={formData.knowEmployee || '—'} />
                {formData.knowEmployeeName && <DataRow label="Employee Name(s)" value={formData.knowEmployeeName} />}
              </div>
            </DataSection>
            </motion.div>

            {/* Employment history */}
            {formData.employment?.some(e => e.company) && (
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}>
                <DataSection title="Employment History">
                  <div className="space-y-4">
                    {formData.employment.filter(e => e.company).map((e, i) => (
                      <div key={i} className="border-l-2 border-bronze-soft pl-4">
                        <div className="brand-label [overflow-wrap:anywhere]">{e.position}</div>
                        <div className="brand-support [overflow-wrap:anywhere] text-brand">{e.company}</div>
                        <div className="brand-meta [overflow-wrap:anywhere]">{e.dateFrom} – {e.dateTo || 'Present'}</div>
                        {e.duties && <div className="brand-support mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{e.duties}</div>}
                      </div>
                    ))}
                  </div>
                </DataSection>
              </motion.div>
            )}

            {/* Education */}
            {(formData.highestEducationLevel || education.length > 0) && (
              <DataSection title="Education">
                <div className="space-y-3">
                  <DataRow label="Highest Education Level" value={formData.highestEducationLevel || '—'} />
                  {education.map((entry, i) => {
                    const credential = [entry.degree, entry.field].filter(Boolean).join(' — ');
                    const school = [entry.institution, entry.location].filter(Boolean).join(' · ');
                    return (
                      <div key={i} className="border-l-2 border-bronze-soft pl-4">
                        {credential && <div className="brand-label [overflow-wrap:anywhere]">{credential}</div>}
                        {school && <div className="brand-support [overflow-wrap:anywhere] text-brand">{school}</div>}
                      </div>
                    );
                  })}
                </div>
              </DataSection>
            )}

            {/* Skills */}
            {(formData.skillsSummary || formData.skillsYearsExperience || formData.skillsPrimaryFocus
              || formData.skillsTechnical || formData.skillsCommunication || formData.certifications
              || formData.computerSkills || formData.fieldLabExperience) && (
              <DataSection title="Skills & Certifications">
                {formData.skillsYearsExperience && <DataRow label="Years of Relevant Experience" value={formData.skillsYearsExperience} />}
                {formData.skillsPrimaryFocus && <DataRow label="Primary Areas of Focus" value={formData.skillsPrimaryFocus} className="mt-2" />}
                {formData.skillsTechnical && <DataRow label="Technical Skills & Field / Lab Tools" value={formData.skillsTechnical} className="mt-2" />}
                {formData.certifications && <DataRow label="Certifications" value={formData.certifications} className="mt-2" />}
                {formData.computerSkills && <DataRow label="Software / Computer Skills" value={formData.computerSkills} className="mt-2" />}
                {formData.fieldLabExperience && <DataRow label="Field / Lab Experience" value={formData.fieldLabExperience} className="mt-2" />}
                {formData.skillsCommunication && <DataRow label="Communication & Team Skills" value={formData.skillsCommunication} className="mt-2" />}
                {formData.skillsSummary && <DataRow label="Additional Skills Summary" value={formData.skillsSummary} className="mt-2" />}
              </DataSection>
            )}

            {/* References */}
            {formData.references?.some(r => r.name) && (
              <DataSection title="References">
                <div className="space-y-4">
                  {formData.references.filter(r => r.name).map((r, i) => (
                    <div key={i} className="border-l-2 border-bronze-soft pl-4">
                      <div className="brand-label [overflow-wrap:anywhere]">{r.name}</div>
                      {(r.company || r.organization) && <div className="brand-support [overflow-wrap:anywhere] text-brand">{r.company || r.organization}</div>}
                      <div className="flex flex-wrap gap-3 mt-1">
                        {r.phone && <span className="brand-meta [overflow-wrap:anywhere]">{r.phone}</span>}
                        {r.email && <span className="brand-meta [overflow-wrap:anywhere]">{r.email}</span>}
                        {r.relationship && <span className="brand-meta [overflow-wrap:anywhere]">{r.relationship}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </DataSection>
            )}

            {/* Affiliations */}
            {formData.affiliations && (
              <DataSection title="Professional Affiliations">
                <DataRow label="Affiliations / Memberships" value={formData.affiliations} />
              </DataSection>
            )}

            {/* Certifications & Disclosures */}
            <DataSection title="Certifications & Legal Disclosures">
              <div className="grid grid-cols-2 gap-3">
                <DataRow label="Reference Authorization Initials" value={formData.certifyInitials || '—'} />
                <DataRow label="Medical Disclosure Initials" value={formData.medInitials || '—'} />
                <DataRow label="Can Perform Duties (ADA)" value={normalizeCanPerformDuties(formData.canPerformDuties) || '—'} />
                <DataRow label="Accommodation Requested" value={formData.needsAccommodation === true ? 'Yes' : formData.needsAccommodation === false ? 'No' : '—'} />
                <DataRow label="Certification Agreed" value={formData.certificationAgreed ? 'Yes' : 'No'} />
                <DataRow label="Electronic Signature" value={formData.certificationSignature || '—'} />
                <DataRow label="Signature Date" value={formData.certificationDate || '—'} />
                <DataRow label="Drug Test Agreed" value={formData.drugTestAgreed ? 'Yes' : 'No'} />
                <DataRow label="Drug Test Signature" value={formData.drugTestSignature || '—'} />
                <DataRow label="Drug Test Date" value={formData.drugTestDate || '—'} />
              </div>
            </DataSection>

            {/* EEO section - access restricted */}
            <div className="bg-white rounded-xl border border-brand-line shadow-sm p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Shield className="w-4 h-4 text-purple-600" />
                  <h2 className="brand-section-title">Self-Identification Data</h2>
                  <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-800">Restricted</span>
                </div>
                <button
                  onClick={() => setShowEEO(!showEEO)}
                  type="button" aria-expanded={showEEO} className="brand-control gap-2 px-2 text-purple-800 hover:bg-purple-50"
                >
                  <Lock className="w-3 h-3" />
                  {showEEO ? 'Hide' : 'Reveal (HR Only)'}
                </button>
              </div>
              {showEEO ? (
                <div className="grid grid-cols-2 gap-3 p-3 bg-purple-50 rounded-lg border border-purple-200">
                  <DataRow label="Gender" value={app.eeoData?.gender || formData.eeoGender || '—'} />
                  <DataRow label="Race / Ethnicity" value={app.eeoData?.race || formData.eeoRace || '—'} />
                  <DataRow label="Veteran Status" value={veteranStatusLabel(app.eeoData?.veteranStatus || formData.veteranStatus)} />
                </div>
              ) : (
                <p className="brand-support">EEO and veteran data is access-restricted. Click Reveal to view (HR Admin only).</p>
              )}
            </div>

            {/* Notes */}
            <div className="bg-white rounded-xl border border-brand-line shadow-sm p-5">
              <h2 className="brand-section-title mb-4 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-bronze" /> Recruiter Notes
              </h2>
              <div className="space-y-3 mb-4">
                {notes.length === 0 && <p className="brand-support">No notes yet.</p>}
                {[...notes].reverse().map((n, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-7 h-7 rounded-full bg-bronze-soft flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-bronze-dark">{(n.authorName || 'A')[0]}</span>
                    </div>
                    <div className="min-w-0 flex-1 rounded-lg bg-brand-soft px-3 py-2.5 [overflow-wrap:anywhere]">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
                        <span className="brand-label">{n.authorName || n.authorEmail}</span>
                        <span className="brand-meta [overflow-wrap:anywhere]">{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="brand-support whitespace-pre-wrap text-brand">{n.note}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <textarea
                  aria-label="Recruiter note"
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Add a recruiter note..."
                  rows={2}
                  className="brand-field flex-1 resize-y px-3 py-2.5"
                />
                <button
                  aria-label="Save recruiter note"
                  onClick={handleAddNote}
                  disabled={savingNote || !newNote.trim()}
                  className="brand-control brand-control--primary shrink-0 self-end px-4 disabled:opacity-60"
                >
                  {savingNote ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
              </div>
              </motion.div>

              {/* Sidebar */}
          <div className="space-y-4">
            {/* Resume */}
            {app.resumeFileUrl && (
              <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
                <h3 className="brand-group-title mb-3 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-bronze" /> Resume
                </h3>
                <a
                  href={app.resumeFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="brand-label flex items-center gap-2 text-brand hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View / Download Resume
                </a>
              </div>
            )}

            {(app.documents || []).length > 0 && (
              <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
                <h3 className="brand-group-title mb-3 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-bronze" /> Application Files
                </h3>
                <div className="space-y-2.5">
                  {app.documents.map(document => (
                    <a
                      key={document.key}
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="brand-label flex items-start gap-2 [overflow-wrap:anywhere] text-brand hover:underline"
                    >
                      {document.restricted ? <Lock className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-purple-600" /> : <Download className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />}
                      <span>{document.label}{document.restricted ? ' (Restricted)' : ''}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Recruiter assignment */}
            <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
              <h3 className="brand-group-title mb-2">Recruiter</h3>
              <p className="brand-support [overflow-wrap:anywhere]">{app.assignedRecruiterEmail || 'Unassigned'}</p>
            </div>

            {/* Stage history */}
            {(app.stageHistory || []).length > 0 && (
              <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
                <h3 className="brand-group-title mb-3 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-bronze" /> Stage History
                </h3>
                <div className="space-y-2">
                  {[...(app.stageHistory || [])].reverse().map((h, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-bronze mt-1.5 flex-shrink-0" />
                      <div className="min-w-0">
                        <div className="brand-label">{HISTORY_STAGE_LABELS[h.stage] || h.stage}</div>
                        <div className="brand-meta [overflow-wrap:anywhere]">{new Date(h.changedAt).toLocaleDateString()} · {h.changedBy}</div>
                        {h.stage === 'rejected' && h.rejectionReason && (
                          <div className="brand-support mt-2 rounded-md bg-brand-soft px-2.5 py-2">
                            <p className="brand-label">Rejection reason</p>
                            <p className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere] text-brand">{h.rejectionReason}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Audit trail */}
            {(app.auditTrail || []).length > 0 && (
              <div className="bg-brand-soft rounded-xl border border-brand-line p-4">
                <h3 className="brand-group-title mb-2">Audit Trail</h3>
                <div className="space-y-1.5">
                  {[...(app.auditTrail || [])].reverse().slice(0, 8).map((a, i) => (
                    <div key={i} className="brand-meta [overflow-wrap:anywhere]">
                      <span className="text-brand-muted">{a.action}</span> — {a.performedBy} · {new Date(a.performedAt).toLocaleDateString()}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog.Root open={Boolean(confirmStage)} onOpenChange={(open) => { if (!open && !updatingStage) closeStageDialog(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/55" />
          <Dialog.Content
            className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-brand-line bg-white p-5 shadow-xl sm:p-6"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              cancelStageButton.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              stageTrigger.current?.focus({ preventScroll: true });
            }}
            onPointerDownOutside={(event) => event.preventDefault()}
          >
            <Dialog.Title className="brand-section-title">Move Candidate?</Dialog.Title>
            <Dialog.Description className="brand-support mt-1">
              This updates the status in the HR portal. No email is sent.
            </Dialog.Description>
            <form className="mt-4 space-y-4" onSubmit={handleStageChangeConfirmed} aria-busy={updatingStage}>
              <div className="flex items-center gap-2.5 rounded-lg bg-brand-soft px-3 py-2.5 text-sm">
                <span className="text-brand-muted">{APPLICATION_STAGE_LABELS[currentStage]}</span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 text-brand-muted" />
                <span className="sr-only">to</span>
                <span className="font-semibold text-navy">{APPLICATION_STAGE_LABELS[confirmStage]}</span>
              </div>
              {confirmStage === 'rejected' && (
                <div>
                  <label htmlFor="rejection-reason" className="brand-label">
                    Rejection reason <span className="font-normal text-brand-muted">(optional)</span>
                  </label>
                  <p id="rejection-reason-help" className="brand-meta mt-1">Visible only to authorized HR staff in this portal.</p>
                  <textarea
                    id="rejection-reason"
                    aria-describedby="rejection-reason-help"
                    value={rejectionReason}
                    onChange={(event) => setRejectionReason(event.target.value)}
                    maxLength={REJECTION_REASON_LIMIT}
                    readOnly={updatingStage}
                    rows={4}
                    className="brand-field mt-2 min-h-24 resize-y px-3 py-2.5"
                  />
                </div>
              )}
              {stageError && <p role="alert" className="text-sm font-medium text-red-700">{stageError}</p>}
              <div className="flex flex-wrap justify-end gap-2 border-t border-brand-line pt-4">
                <button ref={cancelStageButton} type="button" className="brand-control brand-control--outline px-4 disabled:opacity-60" onClick={closeStageDialog} disabled={updatingStage}>
                  Cancel
                </button>
                <button type="submit" className={`brand-control px-4 disabled:opacity-60 ${confirmStage === 'rejected' ? 'bg-red-700 text-white hover:bg-red-800' : 'brand-control--primary'}`} disabled={updatingStage}>
                  {updatingStage ? 'Saving…' : `Yes, move to ${APPLICATION_STAGE_LABELS[confirmStage]}`}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </AdminLayout>
  );
}

function DataSection({ title, children }) {
  return (
    <div className="bg-white rounded-xl border border-brand-line shadow-sm p-5">
      <h2 className="brand-section-title mb-3 border-b border-brand-line pb-2">{title}</h2>
      {children}
    </div>
  );
}

function DataRow({ label, value, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="brand-meta font-semibold">{label}</div>
      <div className="brand-support mt-0.5 [overflow-wrap:anywhere] text-brand">{value || '—'}</div>
    </div>
  );
}
