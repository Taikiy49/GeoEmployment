import React, { useState, useEffect, useRef } from 'react';
import { appClient } from '@/api/localClient';
import { useParams, Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, FileText, Lock, MessageSquare, Clock, ExternalLink, Send, Shield, Download } from 'lucide-react';
import { motion } from 'framer-motion';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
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
          <Link to="/admin/applications" aria-label="Back to applications" className="p-1.5 rounded-lg hover:bg-brand-soft text-brand-muted mt-1">
            <ChevronLeft className="w-4 h-4" />
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-semibold text-navy">{app.firstName} {app.lastName}</h1>
              <StageBadge stage={app.stage} />
            </div>
            <div className="text-xs text-brand-muted mt-0.5">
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
          <h2 id="candidate-status-heading" className="text-xs font-semibold text-brand-muted uppercase tracking-wide mb-3">Move Candidate</h2>
          <div role="group" aria-labelledby="candidate-status-heading" className="flex flex-wrap gap-2">
            {APPLICATION_STAGES.map((stage) => (
              <button
                key={stage}
                type="button"
                aria-pressed={currentStage === stage}
                aria-haspopup={currentStage === stage ? undefined : 'dialog'}
                onClick={(event) => handleStageChange(event, stage)}
                className={`min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 motion-reduce:transition-none ${
                  currentStage === stage
                    ? 'bg-navy text-white border-navy cursor-default'
                    : stage === 'rejected'
                      ? 'bg-white text-red-700 border-red-200 hover:bg-red-50'
                      : 'bg-white text-navy border-brand-line hover:bg-brand-soft'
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
                        <div className="font-medium text-sm text-navy">{e.position}</div>
                        <div className="text-xs text-brand">{e.company}</div>
                        <div className="text-[10px] text-brand-muted">{e.dateFrom} – {e.dateTo || 'Present'}</div>
                        {e.duties && <div className="text-xs text-brand-muted mt-1">{e.duties}</div>}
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
                        {credential && <div className="font-medium text-sm text-navy">{credential}</div>}
                        {school && <div className="text-xs text-brand">{school}</div>}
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
                      <div className="font-medium text-sm text-navy">{r.name}</div>
                      {(r.company || r.organization) && <div className="text-xs text-brand">{r.company || r.organization}</div>}
                      <div className="flex flex-wrap gap-3 mt-1">
                        {r.phone && <span className="text-[10px] text-brand-muted">📞 {r.phone}</span>}
                        {r.email && <span className="text-[10px] text-brand-muted">✉ {r.email}</span>}
                        {r.relationship && <span className="text-[10px] text-brand-muted">{r.relationship}</span>}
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
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-purple-600" />
                  <h2 className="text-sm font-semibold text-navy">Self-Identification Data</h2>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">Restricted</span>
                </div>
                <button
                  onClick={() => setShowEEO(!showEEO)}
                  className="text-[11px] text-purple-600 hover:underline flex items-center gap-1"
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
                <p className="text-xs text-brand-muted italic">EEO and veteran data is access-restricted. Click Reveal to view (HR Admin only).</p>
              )}
            </div>

            {/* Notes */}
            <div className="bg-white rounded-xl border border-brand-line shadow-sm p-5">
              <h2 className="text-sm font-semibold text-navy mb-4 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-bronze" /> Recruiter Notes
              </h2>
              <div className="space-y-3 mb-4">
                {notes.length === 0 && <p className="text-xs text-brand-muted italic">No notes yet.</p>}
                {[...notes].reverse().map((n, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-7 h-7 rounded-full bg-bronze-soft flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-bronze-dark">{(n.authorName || 'A')[0]}</span>
                    </div>
                    <div className="flex-1 bg-brand-soft rounded-lg px-3 py-2.5">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-medium text-brand">{n.authorName || n.authorEmail}</span>
                        <span className="text-[10px] text-brand-muted">{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-xs text-brand leading-relaxed">{n.note}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Textarea
                  aria-label="Recruiter note"
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Add a recruiter note..."
                  rows={2}
                  className="text-sm flex-1 resize-none"
                />
                <Button
                  aria-label="Save recruiter note"
                  onClick={handleAddNote}
                  disabled={savingNote || !newNote.trim()}
                  className="rounded-lg px-4 h-auto bg-bronze hover:bg-bronze-dark text-white self-end"
                >
                  {savingNote ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </div>
              </div>
              </motion.div>

              {/* Sidebar */}
          <div className="space-y-4">
            {/* Resume */}
            {app.resumeFileUrl && (
              <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
                <h3 className="text-xs font-semibold text-navy mb-3 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-bronze" /> Resume
                </h3>
                <a
                  href={app.resumeFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-xs text-bronze hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View / Download Resume
                </a>
              </div>
            )}

            {(app.documents || []).length > 0 && (
              <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
                <h3 className="text-xs font-semibold text-navy mb-3 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-bronze" /> Application Files
                </h3>
                <div className="space-y-2.5">
                  {app.documents.map(document => (
                    <a
                      key={document.key}
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start gap-2 text-xs text-bronze hover:underline"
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
              <h3 className="text-xs font-semibold text-navy mb-2">Recruiter</h3>
              <p className="text-xs text-brand-muted">{app.assignedRecruiterEmail || 'Unassigned'}</p>
            </div>

            {/* Stage history */}
            {(app.stageHistory || []).length > 0 && (
              <div className="bg-white rounded-xl border border-brand-line shadow-sm p-4">
                <h3 className="text-xs font-semibold text-navy mb-3 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-bronze" /> Stage History
                </h3>
                <div className="space-y-2">
                  {[...(app.stageHistory || [])].reverse().map((h, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-bronze mt-1.5 flex-shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-brand">{HISTORY_STAGE_LABELS[h.stage] || h.stage}</div>
                        <div className="text-[10px] text-brand-muted">{new Date(h.changedAt).toLocaleDateString()} · {h.changedBy}</div>
                        {h.stage === 'rejected' && h.rejectionReason && (
                          <div className="mt-2 rounded-md bg-brand-soft px-2.5 py-2 text-xs">
                            <p className="font-medium text-navy">Rejection reason</p>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-brand">{h.rejectionReason}</p>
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
                <h3 className="text-xs font-semibold text-brand-muted mb-2">Audit Trail</h3>
                <div className="space-y-1.5">
                  {[...(app.auditTrail || [])].reverse().slice(0, 8).map((a, i) => (
                    <div key={i} className="text-[10px] text-brand-muted">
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
            <Dialog.Title className="text-lg font-semibold text-navy">Move Candidate?</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm leading-relaxed text-brand-muted">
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
                  <label htmlFor="rejection-reason" className="text-sm font-medium text-navy">
                    Rejection reason <span className="font-normal text-brand-muted">(optional)</span>
                  </label>
                  <p id="rejection-reason-help" className="mt-1 text-xs leading-relaxed text-brand-muted">Visible only to authorized HR staff in this portal.</p>
                  <Textarea
                    id="rejection-reason"
                    aria-describedby="rejection-reason-help"
                    value={rejectionReason}
                    onChange={(event) => setRejectionReason(event.target.value)}
                    maxLength={REJECTION_REASON_LIMIT}
                    readOnly={updatingStage}
                    rows={4}
                    className="mt-2 min-h-24 resize-y text-base sm:text-sm"
                  />
                </div>
              )}
              {stageError && <p role="alert" className="text-sm font-medium text-red-700">{stageError}</p>}
              <div className="flex flex-wrap justify-end gap-2 border-t border-brand-line pt-4">
                <Button ref={cancelStageButton} type="button" variant="outline" className="min-h-11" onClick={closeStageDialog} disabled={updatingStage}>
                  Cancel
                </Button>
                <Button type="submit" className={`min-h-11 text-white ${confirmStage === 'rejected' ? 'bg-red-700 hover:bg-red-800' : 'bg-navy hover:bg-navy/90'}`} disabled={updatingStage}>
                  {updatingStage ? 'Saving…' : `Yes, move to ${APPLICATION_STAGE_LABELS[confirmStage]}`}
                </Button>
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
      <h2 className="text-sm font-semibold text-navy mb-3 border-b border-brand-soft pb-2">{title}</h2>
      {children}
    </div>
  );
}

function DataRow({ label, value, className = '' }) {
  return (
    <div className={className}>
      <div className="text-[10px] text-brand-muted uppercase tracking-wide">{label}</div>
      <div className="text-xs text-brand mt-0.5 leading-relaxed">{value || '—'}</div>
    </div>
  );
}
