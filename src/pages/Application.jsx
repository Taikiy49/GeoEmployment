import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { appClient } from '@/api/localClient';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ExternalLink, Cloud, Loader2, Mail, RotateCcw, X } from 'lucide-react';
import { motion } from 'framer-motion';
import Header from '../components/app/Header';
import useSEO from '../hooks/useSEO';
import AppFooter from '../components/app/AppFooter';
import Stepper, { clampApplicationTask } from '../components/app/Stepper';
import StepShell from '../components/app/StepShell';
import AccessibilityToolbar from '../components/app/AccessibilityToolbar';
import GroupedApplicationStep from '../components/app/GroupedApplicationStep';
import { INITIAL_FORM_DATA } from '../lib/initialFormData';
import { deleteResumeFile, getResumeFile, resumeRecordToAttachment, saveResumeFile } from '../lib/resumeStorage';
import { getApplicationProgress, getSubmissionIssues } from '../lib/applicationValidation';
import { REQUIRED_APPLICATION_FIELDS } from '../../shared/application-validation.js';
import { officeOptionValue } from '../lib/officeOptions';

import StartStep from '../components/steps/StartStep';
import ResumeStep from '../components/steps/ResumeStep';
import ApplicationInfoStep from '../components/steps/ApplicationInfoStep';
import GeneralInfoStep from '../components/steps/GeneralInfoStep';
import EmploymentStep from '../components/steps/EmploymentStep';
import EducationStep from '../components/steps/EducationStep';
import SkillsStep from '../components/steps/SkillsStep';
import ReferencesStep from '../components/steps/ReferencesStep';
import MedicalStep from '../components/steps/MedicalStep';
import AffiliationsStep from '../components/steps/AffiliationsStep';
import CertificationStep from '../components/steps/CertificationStep';
import EEOStep from '../components/steps/EEOStep';
import VeteranStep from '../components/steps/VeteranStep';
import AlcoholDrugStep from '../components/steps/AlcoholDrugStep';
import ReviewStep from '../components/steps/ReviewStep';

const SAVE_DEBOUNCE_MS = 2500;
const FLOW_VERSION = 'simple-v3';
const FINAL_REVIEW_STEP = 6;
const sameResume = (a, b) => a === b || Boolean(a && b && a.filename === b.filename && a.type === b.type && a.content === b.content);

const mapV2Step = step => {
  const value = Number.isFinite(Number(step)) ? Number(step) : 0;
  if (value <= 3) return Math.max(value, 0);
  if (value === 4) return 5;
  return FINAL_REVIEW_STEP;
};

const mapLegacyStep = (step) => {
  const value = Number.isFinite(Number(step)) ? Number(step) : 0;
  if (value <= 0) return 0;
  if (value <= 3) return 1;
  if (value <= 6) return 2;
  if (value <= 10 || value === 14) return 3;
  if (value <= 13) return 5;
  if (value === 15) return 4;
  return FINAL_REVIEW_STEP;
};

const restoreStep = (step, version) => {
  if (version === FLOW_VERSION) {
    const index = Number(step);
    return Number.isFinite(index) ? Math.min(Math.max(Math.trunc(index), 0), FINAL_REVIEW_STEP) : 0;
  }
  if (version === 'simple-v2') return mapV2Step(Math.trunc(Number(step)));
  return mapLegacyStep(step);
};

const restoreCompletedSteps = (steps, version) => (
  [...new Set((Array.isArray(steps) ? steps : []).map(step => restoreStep(step, version)))]
);

const readSavedFormData = (rawValue) => {
  if (!rawValue) return { data: null, savedAt: 0 };
  const parsed = JSON.parse(rawValue);
  const { _localSavedAt = 0, ...data } = parsed;
  return { data, savedAt: Number(_localSavedAt) || 0 };
};

const normalizeSavedForm = data => {
  const blank = () => ({ institution: '', location: '', degree: '', field: '', yearCompleted: '' });
  const entries = (Array.isArray(data?.education) ? data.education : [])
    .filter((item, index) => index < 2 || Object.values(item || {}).some(value => String(value || '').trim()));
  while (entries.length < 2) entries.push(blank());
  return { ...data, education: entries, preferredLocation: officeOptionValue(data?.preferredLocation) };
};

const readActiveTasks = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export default function Application() {
  const { requisitionId } = useParams();

  useSEO(
    'Apply Now | Geolabs, Inc. Careers',
    'Submit your application to join the Geolabs, Inc. team. Complete our online employment application for geotechnical engineering and related positions in Hawaii.'
  );
  const storageKey = `geolabs_application_${requisitionId || 'general'}`;

  const [requisition, setRequisition] = useState(null);
  const [currentStep, setCurrentStep] = useState(() => {
    try {
      return restoreStep(
        localStorage.getItem(`${storageKey}_step`) || '0',
        localStorage.getItem(`${storageKey}_flowVersion`),
      );
    } catch { return 0; }
  });
  const [completedSteps, setCompletedSteps] = useState(() => {
    try {
      return restoreCompletedSteps(
        JSON.parse(localStorage.getItem(`${storageKey}_completed`) || '[]'),
        localStorage.getItem(`${storageKey}_flowVersion`),
      );
    } catch { return []; }
  });
  const [activeTasks, setActiveTasks] = useState(() => {
    try {
      return readActiveTasks(JSON.parse(localStorage.getItem(`${storageKey}_tasks`) || '{}'));
    } catch { return {}; }
  });
  const [formData, setFormData] = useState(() => {
    try {
      const { data } = readSavedFormData(localStorage.getItem(storageKey));
      return data ? normalizeSavedForm({ ...INITIAL_FORM_DATA, ...data }) : INITIAL_FORM_DATA;
    } catch { return INITIAL_FORM_DATA; }
  });
  const [submitted, setSubmitted] = useState(false);
  const [submittedId, setSubmittedId] = useState(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [fixingFromReview, setFixingFromReview] = useState(false);

  // Private cross-device draft state
  const [resumeToken, setResumeToken] = useState(() => {
    try { return localStorage.getItem(`${storageKey}_resumeToken`) || ''; } catch { return ''; }
  });
  const [restoringDraft, setRestoringDraft] = useState(() => new URLSearchParams(window.location.search).has('resume'));
  const [deviceSaveSucceeded, setDeviceSaveSucceeded] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle'); // private link: idle | saving | saved | error
  const [draftRestored, setDraftRestored] = useState(false);
  const [resumeLinkOpen, setResumeLinkOpen] = useState(false);
  const [resumeLinkEmail, setResumeLinkEmail] = useState('');
  const [resumeLinkStatus, setResumeLinkStatus] = useState('idle');
  const [resumeLinkError, setResumeLinkError] = useState('');
  const sendingLinkRef = useRef(false);
  const resumeDialogRef = useRef(null);
  const applicationSurfaceRef = useRef(null);
  useLayoutEffect(() => {
    if (!submitted) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [submitted]);
  const submissionIdRef = useRef('');
  const draftSaveQueueRef = useRef(Promise.resolve());
  const applyingExternalUpdateRef = useRef(false);
  const serverResumeRef = useRef(null);
  const latestLocalSaveRef = useRef((() => {
    try { return readSavedFormData(localStorage.getItem(storageKey)).savedAt; } catch { return 0; }
  })());

  useEffect(() => {
    if (!resumeLinkOpen) return;
    const trigger = document.activeElement;
    const dialog = resumeDialogRef.current;
    const surface = applicationSurfaceRef.current;
    const previousOverflow = document.body.style.overflow;
    if (surface) surface.inert = true;
    document.body.style.overflow = 'hidden';
    const getControls = () => [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')];
    (dialog.querySelector('input') || getControls()[0])?.focus();
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setResumeLinkOpen(false);
      }
      if (event.key === 'Tab') {
        const controls = getControls();
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    dialog.addEventListener('keydown', onKeyDown);
    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      if (surface) surface.inert = false;
      document.body.style.overflow = previousOverflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [resumeLinkOpen]);

  useEffect(() => {
    if (resumeLinkOpen && resumeLinkStatus === 'sent') {
      resumeDialogRef.current?.querySelector('[data-continue-done]')?.focus();
    }
  }, [resumeLinkOpen, resumeLinkStatus]);

  const restoreSavedResume = useCallback(async (baseData = null) => {
    // Draft metadata is authoritative about removal. An IndexedDB delete may
    // still be pending when the applicant reloads or opens another tab.
    if (!baseData?.resumeFileUrl) return baseData;
    try {
      const record = await getResumeFile(storageKey);
      if (!record) return baseData;
      const attachment = await resumeRecordToAttachment(record);
      return {
        ...(baseData || {}),
        resumeFileUrl: `attached:${record.name}`,
        resumeFileName: record.name,
        resumeFileSize: record.size,
        resumeAttachment: attachment,
      };
    } catch (error) {
      console.error('Resume recovery failed:', error);
      return baseData;
    }
  }, [storageKey]);

  // Restore the actual resume file from IndexedDB on refresh or in a new tab.
  useEffect(() => {
    if (restoringDraft) return;
    let active = true;
    restoreSavedResume(formData).then((restored) => {
      if (!active || !restored) return;
      const changed = restored.resumeAttachment !== formData.resumeAttachment
        || restored.resumeFileUrl !== formData.resumeFileUrl;
      if (changed) setFormData(previous => previous.resumeFileUrl !== formData.resumeFileUrl || previous.resumeAttachment
        ? previous
        : { ...previous, resumeAttachment: restored.resumeAttachment, resumeFileUrl: restored.resumeFileUrl, resumeFileName: restored.resumeFileName, resumeFileSize: restored.resumeFileSize });
    });
    return () => { active = false; };
  }, [storageKey, restoringDraft]);

  // Load requisition
  useEffect(() => {
    if (requisitionId) {
      appClient.entities.JobRequisition.filter({ id: requisitionId }).then(([req]) => {
        if (req) {
          setRequisition(req);
          setFormData(prev => ({
            ...prev,
            positionAppliedFor: prev.positionAppliedFor || req.title,
            preferredLocation: prev.preferredLocation || officeOptionValue(req.office),
          }));
        }
      });
    } else {
      setFormData(prev => ({
        ...prev,
        positionAppliedFor: prev.positionAppliedFor || 'General Application',
      }));
    }
  }, [requisitionId]);

  const draftPayload = useCallback((attachment = undefined) => {
    const { resumeAttachment: _resumeAttachment, resumeParsedPreview: _preview, ...persistableFormData } = formData;
    return {
      requisitionId: requisitionId || null,
      requisitionTitle: requisition?.title || formData.positionAppliedFor || '',
      email: String(formData.email || resumeLinkEmail || '').trim(),
      formData: persistableFormData,
      currentStep,
      completedSteps,
      activeTasks,
      flowVersion: FLOW_VERSION,
      savedAt: new Date().toISOString(),
      // Omitted = leave the server file alone; null = explicitly remove it.
      ...(attachment !== undefined ? { resumeAttachment: attachment } : {}),
    };
  }, [formData, requisitionId, requisition, currentStep, completedSteps, activeTasks, resumeLinkEmail]);

  const attachmentToFile = attachment => {
    const binary = atob(attachment.content);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new File([bytes], attachment.filename, { type: attachment.type || 'application/octet-stream', lastModified: Date.now() });
  };

  // Restore a private server draft when a continue link is opened.
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('resume');
    if (token === null) return;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    fetch(`/api/application-drafts/resume?token=${encodeURIComponent(token)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'This private link could not be opened.');
        return result.draft;
      })
      .then(async draft => {
        if (!active) return;
        if (!draft?.formData) throw new Error('This private link could not be opened.');
        const attachment = draft.resumeAttachment?.content && draft.resumeAttachment?.filename ? draft.resumeAttachment : null;
        const file = attachment ? attachmentToFile(attachment) : null;
        if (file) await saveResumeFile(storageKey, file).catch(() => {});
        else await deleteResumeFile(storageKey).catch(() => {});
        if (!active) return;
        serverResumeRef.current = { token, attachment };
        const restored = normalizeSavedForm({
          ...INITIAL_FORM_DATA,
          ...draft.formData,
          resumeAttachment: attachment,
          resumeFileUrl: attachment ? `attached:${attachment.filename}` : '',
          resumeFileName: attachment?.filename || '',
          resumeFileSize: file?.size || 0,
        });
        setFormData(restored);
        setCurrentStep(restoreStep(draft.currentStep ?? 1, draft.flowVersion));
        setCompletedSteps(restoreCompletedSteps(draft.completedSteps || [], draft.flowVersion));
        setActiveTasks(readActiveTasks(draft.activeTasks));
        setResumeToken(token);
        setSaveStatus('saved');
        try { localStorage.setItem(`${storageKey}_resumeToken`, token); } catch {}
        setDraftRestored(true);
        urlParams.delete('resume');
        const cleaned = `${window.location.pathname}${urlParams.size ? `?${urlParams}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', cleaned);
      })
      .catch(error => {
        if (!active) return;
        setResumeLinkError(error.name === 'AbortError' ? 'The private link took too long to open. Try opening the link again.' : error.message);
        setResumeLinkOpen(true);
        urlParams.delete('resume');
        window.history.replaceState({}, '', `${window.location.pathname}${urlParams.size ? `?${urlParams}` : ''}`);
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setRestoringDraft(false);
      });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, []);

  // Persist lightweight fields synchronously after every committed edit.
  useLayoutEffect(() => {
    if (restoringDraft) return;
    if (applyingExternalUpdateRef.current) {
      applyingExternalUpdateRef.current = false;
      return;
    }
    try {
      const { resumeAttachment, ...persistableFormData } = formData;
      const savedAt = Date.now();
      latestLocalSaveRef.current = savedAt;
      localStorage.setItem(storageKey, JSON.stringify({ ...persistableFormData, _localSavedAt: savedAt }));
      setDeviceSaveSucceeded(true);
    } catch { setDeviceSaveSucceeded(false); }
  }, [formData, storageKey, restoringDraft]);

  useLayoutEffect(() => {
    if (restoringDraft) return;
    try {
      localStorage.setItem(`${storageKey}_step`, String(currentStep));
      localStorage.setItem(`${storageKey}_completed`, JSON.stringify(completedSteps));
      localStorage.setItem(`${storageKey}_tasks`, JSON.stringify(activeTasks));
      localStorage.setItem(`${storageKey}_flowVersion`, FLOW_VERSION);
    } catch {}
  }, [currentStep, completedSteps, activeTasks, storageKey, restoringDraft]);

  // Keep multiple open tabs synchronized to the newest saved draft.
  useEffect(() => {
    const handleStorage = async (event) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === storageKey && event.newValue) {
        try {
          const { data, savedAt } = readSavedFormData(event.newValue);
          if (!data || savedAt <= latestLocalSaveRef.current) return;
          latestLocalSaveRef.current = savedAt;
          const restored = await restoreSavedResume({ ...INITIAL_FORM_DATA, ...data });
          if (savedAt !== latestLocalSaveRef.current) return;
          applyingExternalUpdateRef.current = true;
          setFormData(normalizeSavedForm(restored || { ...INITIAL_FORM_DATA, ...data }));
          setDeviceSaveSucceeded(true);
          setDraftRestored(true);
        } catch {}
      }
      if (event.key === `${storageKey}_step` && event.newValue !== null) {
        setCurrentStep(restoreStep(event.newValue, FLOW_VERSION));
      }
      if (event.key === `${storageKey}_completed` && event.newValue) {
        try {
          setCompletedSteps(restoreCompletedSteps(JSON.parse(event.newValue), FLOW_VERSION));
        } catch {}
      }
      if (event.key === `${storageKey}_tasks` && event.newValue) {
        try {
          setActiveTasks(readActiveTasks(JSON.parse(event.newValue)));
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [restoreSavedResume, storageKey]);

  // Once a private link exists, keep the draft current. Serialize PUTs so a
  // slow save cannot overwrite a newer edit or resurrect a removed attachment.
  useEffect(() => {
    if (restoringDraft || !resumeToken || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(formData.email || '').trim()) || currentStep === 0) return;
    setSaveStatus('saving');
    let cancelled = false;
    const timer = setTimeout(() => {
      const save = async () => {
        if (cancelled) return;
        const attachment = formData.resumeAttachment || (formData.resumeFileUrl ? undefined : null);
        const previous = serverResumeRef.current;
        const change = previous?.token === resumeToken && sameResume(attachment, previous.attachment)
          ? undefined : attachment;
        try {
          const response = await fetch('/api/application-drafts', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${resumeToken}` },
            body: JSON.stringify({ draft: draftPayload(change) }),
            signal: AbortSignal.timeout(15000),
          });
          if (!response.ok) throw new Error(response.status === 404 ? 'EXPIRED' : 'SAVE_FAILED');
          if (change !== undefined) serverResumeRef.current = { token: resumeToken, attachment };
          if (!cancelled) setSaveStatus('saved');
        } catch (error) {
          if (cancelled) return;
          if (error.message === 'EXPIRED') {
            setResumeToken('');
            try { localStorage.removeItem(`${storageKey}_resumeToken`); } catch {}
          }
          setSaveStatus('error');
        }
      };
      draftSaveQueueRef.current = draftSaveQueueRef.current.then(save, save);
    }, SAVE_DEBOUNCE_MS);

    return () => { cancelled = true; clearTimeout(timer); };
  }, [formData, currentStep, completedSteps, activeTasks, resumeToken, draftPayload, storageKey, restoringDraft]);

  const emailContinueLink = async () => {
    if (sendingLinkRef.current) return;
    const email = String(resumeLinkEmail || formData.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setResumeLinkError('Enter a valid email address.');
      return;
    }
    sendingLinkRef.current = true;
    setResumeLinkStatus('sending');
    setResumeLinkError('');
    try {
      let attachment = formData.resumeAttachment || null;
      if (!attachment && formData.resumeFileUrl) {
        const record = await getResumeFile(storageKey).catch(() => null);
        if (record) attachment = await resumeRecordToAttachment(record);
      }
      const savedDraft = draftPayload(attachment);
      const response = await fetch('/api/application-drafts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousToken: resumeToken || undefined,
          draft: {
            ...savedDraft,
            email,
            formData: { ...savedDraft.formData, email },
          },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The private link could not be sent.');
      setResumeToken(result.token);
      setFormData(previous => ({ ...previous, email }));
      localStorage.setItem(`${storageKey}_resumeToken`, result.token);
      serverResumeRef.current = { token: result.token, attachment };
      setResumeLinkEmail(email);
      setResumeLinkStatus('sent');
      setSaveStatus('saved');
    } catch (error) {
      setResumeLinkError(error.message);
      setResumeLinkStatus('idle');
    } finally {
      sendingLinkRef.current = false;
    }
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(storageKey);
      localStorage.removeItem(`${storageKey}_step`);
      localStorage.removeItem(`${storageKey}_completed`);
      localStorage.removeItem(`${storageKey}_tasks`);
      localStorage.removeItem(`${storageKey}_flowVersion`);
      localStorage.removeItem(`${storageKey}_submissionId`);
      const token = resumeToken;
      localStorage.removeItem(`${storageKey}_resumeToken`);
      if (token) fetch('/api/application-drafts', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {});
      deleteResumeFile(storageKey).catch(() => {});
    } catch {}
  };

  const goToStep = useCallback((step) => {
    setCurrentStep(step);
  }, []);

  const goNext = useCallback(() => {
    setCompletedSteps(prev => prev.includes(currentStep) ? prev : [...prev, currentStep]);
    goToStep(currentStep + 1);
  }, [currentStep, goToStep]);

  const goBack = useCallback(() => {
    goToStep(currentStep - 1);
  }, [currentStep, goToStep]);

  const goFixReviewItem = useCallback((step, task = 0) => {
    setFixingFromReview(true);
    setActiveTasks(previous => ({ ...previous, [step]: task }));
    goToStep(step);
  }, [goToStep]);

  const returnToReview = useCallback(() => {
    setFixingFromReview(false);
    goToStep(FINAL_REVIEW_STEP);
  }, [goToStep]);

  const handleSubmit = async () => {
    let submissionResumeAttachment = formData.resumeAttachment;
    if (formData.resumeFileUrl && !submissionResumeAttachment) {
      const storedResume = await getResumeFile(storageKey).catch(() => null);
      if (!storedResume) {
        throw new Error('Your saved resume could not be recovered. Please attach it again before submitting.');
      }
      submissionResumeAttachment = await resumeRecordToAttachment(storedResume);
    }
    const submissionIssues = getSubmissionIssues(formData);
    if (submissionIssues.length) {
      throw new Error(`Complete these required items before submitting: ${submissionIssues.map(item => item.label).join('; ')}.`);
    }

    const now = new Date().toISOString();
    setCompletedSteps(prev => prev.includes(currentStep) ? prev : [...prev, currentStep]);

    const eeoData = {
      gender: formData.eeoGender,
      race: formData.eeoRace,
      veteranStatus: formData.veteranStatus,
    };

    const {
      eeoGender, eeoRace, veteranStatus,
      disabilityName, disabilityDate, disabilityEmployeeId, disabilityStatus,
      disabilitySignature, disabilitySignatureDate,
      resumeAttachment, resumeParsedPreview, ...appDataClean
    } = formData;

    // A lost response or refresh must retry the same submission, not send another email.
    if (!submissionIdRef.current) {
      try { submissionIdRef.current = localStorage.getItem(`${storageKey}_submissionId`) || ''; } catch {}
      submissionIdRef.current ||= crypto.randomUUID();
      try { localStorage.setItem(`${storageKey}_submissionId`, submissionIdRef.current); } catch {}
    }
    const applicationId = submissionIdRef.current;

    const finalPayload = {
      id: applicationId,
      requisitionId: requisitionId || null,
      requisitionTitle: requisition?.title || formData.positionAppliedFor || '',
      stage: 'applied',
      status: 'active',
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email,
      phone: formData.phone || formData.cell,
      positionAppliedFor: formData.positionAppliedFor,
      preferredLocation: formData.preferredLocation,
      applicationData: appDataClean,
      resumeFileUrl: formData.resumeFileUrl,
      submittedAt: now,
      isDraft: false,
      eeoData,
      stageHistory: [{ stage: 'applied', changedAt: now, changedBy: 'applicant', note: 'Application submitted' }],
      auditTrail: [{ action: 'Application submitted', performedBy: formData.email, performedAt: now, details: 'Initial submission via applicant portal' }],
      source: 'applicant_portal',
    };

    const deliveryResponse = await fetch('/api/submit-application', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...finalPayload,
        resumeAttachment: submissionResumeAttachment,
      }),
    });
    const deliveryResult = await deliveryResponse.json().catch(() => ({}));
    if (!deliveryResponse.ok) {
      const message = deliveryResult.error || 'We could not deliver your application to HR. Please try again.';
      throw new Error(deliveryResult.applicationId ? `${message} Application reference: ${deliveryResult.applicationId}` : message);
    }

    clearDraft();
    submissionIdRef.current = '';
    setSubmittedId(deliveryResult.applicationId || applicationId);
    setConfirmationSent(Boolean(deliveryResult.confirmationSent));
    setSubmitted(true);
  };

  const stepProps = { formData, setFormData, onNext: goNext, onBack: goBack };
  const activeTask = clampApplicationTask(currentStep, activeTasks[currentStep]);
  const submissionIssues = getSubmissionIssues(formData);
  const applicationProgress = getApplicationProgress(submissionIssues);
  const cloudEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(formData.email || '').trim());
  const savingRemotely = Boolean(resumeToken && cloudEmailValid && saveStatus === 'saving');
  const savedRemotely = Boolean(resumeToken && cloudEmailValid && saveStatus === 'saved');
  const saveMessage = savingRemotely ? 'Saving securely…'
    : savedRemotely ? 'Saved securely'
      : resumeToken && !cloudEmailValid ? 'Enter a valid email to sync across devices'
        : resumeToken && saveStatus === 'error' ? (deviceSaveSucceeded ? 'Saved on this device only' : 'Could not save your progress')
          : deviceSaveSucceeded ? 'Saved on this device' : 'Could not save on this device';
  const openContinueLink = () => {
    if (!sendingLinkRef.current) {
      setResumeLinkEmail(formData.email || '');
      setResumeLinkError('');
      setResumeLinkStatus('idle');
    }
    setResumeLinkOpen(true);
  };
  const setActiveTask = taskIndex => {
    setActiveTasks(previous => ({ ...previous, [currentStep]: taskIndex }));
  };

  const renderStep = () => {
    switch (currentStep) {
      case 0: return <StartStep onNext={goNext} requisition={requisition} />;
      case 1: return (
        <GroupedApplicationStep onBack={goBack} onNext={goNext} stepIndex={1} activeTask={activeTask} onTaskChange={setActiveTask}>
          <ResumeStep {...stepProps} resumeStorageKey={storageKey} />
          <ApplicationInfoStep {...stepProps} />
          <GeneralInfoStep {...stepProps} />
        </GroupedApplicationStep>
      );
      case 2: return (
        <GroupedApplicationStep onBack={goBack} onNext={goNext} stepIndex={2} activeTask={activeTask} onTaskChange={setActiveTask}>
          <EmploymentStep {...stepProps} />
          <EducationStep {...stepProps} />
          <SkillsStep {...stepProps} />
        </GroupedApplicationStep>
      );
      case 3: return (
        <GroupedApplicationStep onBack={goBack} onNext={goNext} stepIndex={3} activeTask={activeTask} onTaskChange={setActiveTask}>
          <ReferencesStep {...stepProps} />
          <MedicalStep {...stepProps} />
          <AffiliationsStep {...stepProps} />
          <CertificationStep {...stepProps} />
        </GroupedApplicationStep>
      );
      case 4: return <AlcoholDrugStep {...stepProps} />;
      case 5: return (
        <GroupedApplicationStep onBack={goBack} onNext={goNext} stepIndex={5} activeTask={activeTask} onTaskChange={setActiveTask}>
          <EEOStep {...stepProps} />
          <VeteranStep {...stepProps} />
        </GroupedApplicationStep>
      );
      case 6: return <ReviewStep formData={formData} onBack={goBack} onSubmit={handleSubmit} onNavigate={goFixReviewItem} requiredFields={REQUIRED_APPLICATION_FIELDS} />;
      default: return null;
    }
  };

  if (restoringDraft) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header />
        <main id="main-content" tabIndex={-1} className="brand-container py-10">
          <div role="status" className="mx-auto flex max-w-6xl items-center gap-3 rounded-lg border border-brand-line bg-white p-5 text-sm text-brand">
            <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />
            Restoring your saved application…
          </div>
        </main>
        <AppFooter />
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header />
        <main id="main-content" tabIndex={-1} className="max-w-2xl mx-auto px-2 py-8 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/5 p-4 sm:p-5"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, duration: 0.5, type: 'spring', stiffness: 100 }}
              className="w-20 h-20 rounded-full bg-green-50 border-2 border-green-200 flex items-center justify-center mx-auto mb-6"
            >
              <CheckCircle2 aria-hidden="true" className="w-10 h-10 text-green-600" />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="inline-flex items-center gap-2 bg-brand/10 border border-brand/20 rounded-lg px-4 py-1.5 mb-4"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-brand" />
              <span className="text-xs font-bold text-brand-hover tracking-widest uppercase">Application Received</span>
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.4 }}
              className="text-3xl font-bold text-gray-900 mb-3 tracking-tight"
            >
              You're in the pipeline!
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.4 }}
              className="text-sm text-gray-600 leading-relaxed mb-6"
            >
              Thank you, <strong className="text-gray-900">{formData.firstName}</strong>. Your application for <strong className="text-brand">{requisition?.title || formData.positionAppliedFor || 'this position'}</strong> has been received and our team will review it shortly.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.4 }}
              className="bg-gray-50 rounded-xl border border-gray-200 p-4 mb-8 text-left"
            >
              <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-1">Confirmation details</div>
              <div className="text-xs text-gray-600">
                {confirmationSent ? 'Confirmation sent to:' : 'Applicant email:'}{' '}
                <strong className="text-gray-900">{formData.email}</strong>
              </div>
              <div className="text-xs text-gray-500 mt-1">Application ID: <code className="font-mono text-brand text-[11px]">{submittedId}</code></div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.4 }}
            >
              <Link
                to="/#open-roles"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-bold bg-brand hover:bg-brand-hover text-white transition-colors"
              >
                <ExternalLink aria-hidden="true" className="w-4 h-4" /> View All Open Positions
              </Link>
            </motion.div>
          </motion.div>
        </main>
        <AppFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div ref={applicationSurfaceRef}>
      <Header />
      <main id="main-content" tabIndex={-1} className="brand-container py-8 sm:py-10">
        <div className="max-w-6xl mx-auto space-y-5">

          {/* Draft restored banner */}
          {draftRestored && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-lg px-5 py-3"
            >
              <RotateCcw aria-hidden="true" className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <p className="text-xs text-blue-700 flex-1">
                <strong>Your progress has been restored.</strong> Pick up right where you left off.
              </p>
              <button type="button" onClick={() => setDraftRestored(false)} aria-label="Dismiss restored progress message" className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded text-blue-700 hover:bg-blue-100"><X aria-hidden="true" className="h-4 w-4" /></button>
            </motion.div>
          )}

          {currentStep > 0 && (
            <div className={requisition
              ? 'flex flex-col gap-3 rounded-lg border border-brand-line bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5'
              : 'flex justify-end'}>
              {requisition && (
                <div className="min-w-0 break-words">
                  <p className="text-sm font-bold text-brand">{requisition.title}</p>
                  <p className="text-xs text-brand-muted">{requisition.department} · {requisition.office || 'Geolabs, Inc.'}</p>
                </div>
              )}
              <div className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 ${requisition ? 'sm:justify-end' : 'justify-end'}`}>
                <div role="status" aria-live="polite" aria-atomic="true" className="flex items-center gap-1.5 text-xs text-brand-muted">
                  {savingRemotely
                    ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 motion-safe:animate-spin" />
                    : <Cloud aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${savedRemotely ? 'text-green-700' : ''}`} />}
                  {saveMessage}
                </div>
                <button type="button" onClick={openContinueLink} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand/25 bg-brand-soft px-3 text-left text-xs font-semibold text-brand hover:bg-brand/10">
                  <Mail aria-hidden="true" className="h-4 w-4 shrink-0" /> Continue on another device
                </button>
              </div>
            </div>
          )}

          {fixingFromReview && currentStep !== FINAL_REVIEW_STEP && (
            <div className="flex flex-col gap-2 rounded-lg border border-brand/25 bg-brand-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900">Updating your application</p>
                <p className="text-xs text-brand-muted">Return to the final review whenever you’re ready.</p>
              </div>
              <button
                type="button"
                onClick={returnToReview}
                className="min-h-11 flex-shrink-0 rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white hover:bg-brand-hover"
              >
                Return to final review
              </button>
            </div>
          )}

          <AccessibilityToolbar targetSelector="#application-step-content" contentKey={`${currentStep}-${activeTask}`} />

          <div className="rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/5 overflow-hidden bg-white">
            {currentStep > 0 && (
              <motion.div
                className="px-4 sm:px-6 pt-5 pb-4 border-b border-slate-200 bg-slate-50/90"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
              >
                <Stepper
                  currentStep={currentStep}
                  progress={applicationProgress}
                  onStepClick={goToStep}
                  activeTask={activeTask}
                  onTaskClick={setActiveTask}
                  reviewHasBlockers={submissionIssues.length > 0}
                />
              </motion.div>
            )}
            <div className="px-5 py-5 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
              <StepShell stepKey={`${currentStep}-${activeTask}`}>
                {renderStep()}
              </StepShell>
            </div>
          </div>
        </div>
      </main>
      <AppFooter />
      </div>
      {resumeLinkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget) setResumeLinkOpen(false); }}>
          <div ref={resumeDialogRef} role="dialog" aria-modal="true" aria-labelledby="continue-link-title" className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-hover">Save and continue later</p>
                <h2 id="continue-link-title" className="mt-1 text-xl font-extrabold tracking-tight text-slate-950">Email me a private link</h2>
              </div>
              <button type="button" onClick={() => setResumeLinkOpen(false)} className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-brand-muted hover:bg-brand-soft hover:text-brand" aria-label="Close"><X aria-hidden="true" className="h-4 w-4" /></button>
            </div>
            {resumeLinkStatus === 'sent' ? (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div><p className="text-sm font-bold text-emerald-900">Private link sent</p><p className="mt-1 text-xs leading-relaxed text-emerald-800">Check <strong>{resumeLinkEmail}</strong>. Your application will now save securely and can be continued on another device.</p></div>
                </div>
                <button type="button" data-continue-done onClick={() => setResumeLinkOpen(false)} className="mt-4 w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800">Done</button>
              </div>
            ) : (
              <form noValidate onSubmit={event => { event.preventDefault(); void emailContinueLink(); }}>
                <p className="mt-3 text-xs leading-relaxed text-slate-600">We’ll securely save your current progress and email a private link that expires in 30 days. Do not forward the email—anyone with the link can access your saved application.</p>
                <label htmlFor="continue-email" className="mt-5 block text-[11px] font-bold uppercase tracking-[0.1em] text-slate-700">Email address</label>
                <input id="continue-email" type="email" value={resumeLinkEmail} onChange={event => setResumeLinkEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" className="mt-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-950 focus:border-brand focus:ring-brand/25" />
                {resumeLinkError && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{resumeLinkError}</p>}
                <button type="submit" disabled={resumeLinkStatus === 'sending'} className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white shadow-lg shadow-black/10 hover:bg-brand-hover disabled:cursor-wait disabled:opacity-60">
                  {resumeLinkStatus === 'sending' ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending private link…</> : <><Mail className="h-4 w-4" /> Email my link</>}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
