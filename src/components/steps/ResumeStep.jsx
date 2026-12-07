import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, Loader2, Sparkles, ShieldCheck, X } from 'lucide-react';
import FormSection from '../app/FormSection';
import NavigationButtons from '../app/NavigationButtons';
import { deleteResumeFile, saveResumeFile, blobToBase64 } from '@/lib/resumeStorage';
import { countResumeValues, mergeResumeAutofill, summarizeResumeData } from '@/lib/resumeAutofill';
import { MAX_RESUME_BYTES, RESUME_SIZE_ERROR } from '@/lib/resumeLimits';

const ACCEPTED_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

const sameAttachment = (left, right) => left === right || (
  Boolean(left && right)
  && left.filename === right.filename
  && left.type === right.type
  && left.content === right.content
);

export default function ResumeStep({ formData, setFormData, onNext, onBack, resumeStorageKey }) {
  const inputRef = useRef(null);
  const pickerRef = useRef(null);
  const attachingRef = useRef(false);
  const analysisRef = useRef(null);
  const analyzedAttachmentRef = useRef(null);
  const restorePickerFocusRef = useRef(false);
  const attachment = formData.resumeAttachment;
  const previousAttachmentRef = useRef(attachment);
  const [dragOver, setDragOver] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [parseStatus, setParseStatus] = useState(formData.resumeAutoFillTimestamp ? 'applied' : 'idle');
  const [parseError, setParseError] = useState('');
  const [parsedResume, setParsedResume] = useState(null);
  const hasResume = Boolean(formData.resumeFileUrl);
  const isAttached = !isAttaching && Boolean(attachment?.content);
  const chooseLabel = hasResume ? 'Choose a different resume' : 'Choose resume file';

  const resetAnalysis = useCallback(() => {
    analysisRef.current?.abort();
    analysisRef.current = null;
    analyzedAttachmentRef.current = null;
    setParsedResume(null);
    setParseStatus('idle');
    setParseError('');
  }, []);

  useEffect(() => {
    if (previousAttachmentRef.current && !sameAttachment(previousAttachmentRef.current, attachment)) {
      resetAnalysis();
    }
    previousAttachmentRef.current = attachment;
  }, [attachment, resetAnalysis]);

  useEffect(() => () => analysisRef.current?.abort(), []);

  useEffect(() => {
    if (!hasResume && restorePickerFocusRef.current) {
      restorePickerFocusRef.current = false;
      pickerRef.current?.focus();
    }
  }, [hasResume]);

  const handleFile = useCallback(async (f) => {
    if (!f || attachingRef.current) return;
    if (!ACCEPTED_TYPES.includes(f.type) && !f.name.match(/\.(pdf|doc|docx|txt)$/i)) {
      setErrorMsg('Unsupported file type. Please upload PDF, DOC, DOCX, or TXT.');
      return;
    }
    if (!f.size) {
      setErrorMsg('This file is empty. Please choose a resume with content.');
      return;
    }
    if (f.size > MAX_RESUME_BYTES) {
      setErrorMsg(RESUME_SIZE_ERROR);
      return;
    }
    attachingRef.current = true;
    setIsAttaching(true);
    setErrorMsg('');
    resetAnalysis();

    try {
      const content = await blobToBase64(f);
      await saveResumeFile(resumeStorageKey, f);
      setFormData(prev => ({
        ...prev,
        resumeFileUrl: `attached:${f.name}`,
        resumeFileName: f.name,
        resumeFileSize: f.size,
        // Prior autofilled answers stay intact, but the new file has not been analyzed.
        resumeAutoFillTimestamp: '',
        resumeAutoFillModel: '',
        resumeAutoFillFields: 0,
        resumeAttachment: {
          filename: f.name,
          content,
          type: f.type || 'application/octet-stream',
        },
      }));
    } catch {
      setErrorMsg('Could not attach this resume. Please try again or choose another file.');
    } finally {
      attachingRef.current = false;
      setIsAttaching(false);
    }
  }, [resetAnalysis, resumeStorageKey, setFormData]);

  const analyzeResume = async () => {
    if (attachingRef.current || analysisRef.current) return;
    if (!attachment?.content) {
      setParseError('Your saved resume could not be opened. Please attach it again.');
      setParseStatus('error');
      return;
    }
    const controller = new AbortController();
    analysisRef.current = controller;
    analyzedAttachmentRef.current = attachment;
    setParseStatus('analyzing');
    setParseError('');
    try {
      const response = await fetch('/api/parse-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ resumeAttachment: attachment }),
      });
      const result = await response.json().catch(() => ({}));
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(result.error || 'Resume analysis failed.');
      if (!countResumeValues(result.data)) throw new Error('We could not find application details in this resume. You can continue manually.');
      setParsedResume(result);
      setParseStatus('preview');
    } catch (error) {
      if (controller.signal.aborted) return;
      setParseError(error.message || 'We could not analyze this resume. You can continue manually.');
      setParseStatus('error');
    } finally {
      if (analysisRef.current === controller) analysisRef.current = null;
    }
  };

  const applyAutofill = () => {
    const analyzed = analyzedAttachmentRef.current;
    if (!parsedResume?.data || !sameAttachment(attachment, analyzed)) return;
    setFormData(previous => sameAttachment(previous.resumeAttachment, analyzed)
      ? mergeResumeAutofill(previous, parsedResume.data, parsedResume)
      : previous);
    setParseStatus('applied');
  };

  const removeResume = () => {
    if (attachingRef.current) return;
    resetAnalysis();
    setErrorMsg('');
    restorePickerFocusRef.current = true;
    deleteResumeFile(resumeStorageKey).catch(() => {});
    setFormData(prev => ({
      ...prev,
      resumeFileUrl: '',
      resumeFileName: '',
      resumeFileSize: 0,
      resumeAttachment: null,
      resumeAutoFillTimestamp: '',
      resumeAutoFillModel: '',
      resumeAutoFillFields: 0,
    }));
  };

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  }, [handleFile]);

  return (
    <div>
      <FormSection
        title="Resume"
        description="Attach a PDF, DOC, DOCX, or TXT resume. It will be delivered securely with your application."
      >
        {/* Upload area */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`
            relative border-2 border-dashed rounded-xl p-4 text-center transition-[color,background-color,border-color,box-shadow,transform]
            ${dragOver
              ? 'border-brand bg-brand-soft'
              : isAttached
                ? 'border-success bg-success-soft'
                : 'border-brand-line bg-brand-soft hover:border-brand-focus'
            }
          `}
        >
          <input
            ref={inputRef}
            id="resume-input"
            type="file"
            aria-label="Upload resume"
            accept=".pdf,.doc,.docx,.txt"
            className="hidden"
            onChange={(e) => {
              const selectedFile = e.target.files[0];
              e.target.value = '';
              handleFile(selectedFile);
            }}
          />
          <button
            ref={pickerRef}
            type="button"
            aria-label={chooseLabel}
            onClick={() => inputRef.current?.click()}
            disabled={isAttaching}
            className="absolute inset-0 rounded-xl cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-focus disabled:cursor-wait"
          />
          <div className="relative pointer-events-none">
            {hasResume ? (
              <div className="flex items-center justify-center gap-2 sm:gap-3">
                <FileText aria-hidden="true" className="h-7 w-7 shrink-0 text-brand-muted" />
                <div className="min-w-0 text-left">
                  <p className="text-sm font-medium text-brand [overflow-wrap:anywhere]">{formData.resumeFileName || 'Resume uploaded'}</p>
                  {formData.resumeFileSize > 0 && (
                    <p className="mt-0.5 text-xs text-brand-muted">
                      {formData.resumeFileSize < 1024 ? 'Less than 1 KB' : `${(formData.resumeFileSize / 1024).toFixed(1)} KB`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Remove resume"
                  onClick={removeResume}
                  disabled={isAttaching}
                  className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-brand-muted hover:bg-brand-soft hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-focus disabled:opacity-50"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <Upload aria-hidden="true" className="mx-auto mb-3 h-10 w-10 text-brand-muted" />
                <p className="text-sm font-medium text-brand">Drag & drop your resume here</p>
                <p className="mt-1 text-xs text-brand-muted">PDF, DOC, DOCX, TXT · Max 2 MB</p>
              </>
            )}
            <span aria-hidden="true" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-brand-line bg-white px-4 py-2 text-sm font-semibold text-brand">
              {chooseLabel}
            </span>
          </div>
        </div>

        {isAttaching && (
          <div role="status" className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-brand-hover">
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            Attaching and saving your resume…
          </div>
        )}

        {/* Status messages */}
        {errorMsg && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            <p className="text-xs text-red-700">{errorMsg}</p>
          </div>
        )}

        {isAttached && (
          <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <p className="text-xs text-emerald-800">
              Resume attached and ready to send with your application.
            </p>
          </div>
        )}

        {isAttached && (
          <div className="mt-5 overflow-hidden rounded-xl border border-brand-line bg-white">
            <div className="p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-slate-950">Save time with resume autofill</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Résumé autofill can extract contact information, employment, education, credentials, skills, software, and professional references for your review.
                  </p>
                </div>
              </div>

              {parseStatus === 'idle' && (
                <>
                  <button
                    type="button"
                    onClick={analyzeResume}
                    className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover sm:w-auto"
                  >
                    <Sparkles className="h-4 w-4" />
                    Autofill from this resume
                  </button>
                  <div className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-slate-500">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>By selecting autofill, a temporary copy is processed securely only to extract application details. Nothing is applied until you review and approve it.</span>
                  </div>
                </>
              )}

              {parseStatus === 'analyzing' && (
                <div role="status" className="mt-4 flex items-center gap-3 rounded-lg border border-brand-line bg-brand-soft p-3 text-sm font-medium text-brand">
                  <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" />
                  Reading your resume and organizing application details…
                </div>
              )}

              {parseStatus === 'preview' && parsedResume && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Resume details are ready</p>
                      <p className="mt-1 text-[11px] text-slate-500">Review every autofilled answer as you continue through the application.</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                      {countResumeValues(parsedResume.data)} details
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {summarizeResumeData(parsedResume.data).map(item => (
                      <div key={item.label} className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-[11px]">
                        <span className="font-medium text-slate-700">{item.label}</span>
                        <span className="font-bold text-brand-hover">{item.count}</span>
                      </div>
                    ))}
                  </div>
                  {parsedResume.warnings?.length > 0 && (
                    <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Please double-check</p>
                      <ul className="mt-1 space-y-1 text-[10px] leading-relaxed text-amber-800">
                        {parsedResume.warnings.slice(0, 3).map(warning => <li key={warning}>• {warning}</li>)}
                      </ul>
                    </div>
                  )}
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={applyAutofill}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Apply resume details
                    </button>
                    <button
                      type="button"
                      onClick={resetAnalysis}
                      className="min-h-11 rounded-lg border border-brand-line px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-soft"
                    >
                      Not now
                    </button>
                  </div>
                </div>
              )}

              {parseStatus === 'applied' && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-xs font-bold text-emerald-800">Resume details added</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-emerald-700">We filled blank fields only. Continue through each section to confirm everything is complete and accurate.</p>
                  </div>
                </div>
              )}

              {parseStatus === 'error' && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
                  <div role="alert" className="flex items-start gap-2">
                    <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                    <p className="text-sm text-red-700">{parseError}</p>
                  </div>
                  <button type="button" onClick={analyzeResume} className="mt-1 min-h-11 px-1 text-sm font-semibold text-red-700 underline underline-offset-4 hover:text-red-900">Try again</button>
                </div>
              )}
            </div>
          </div>
        )}
      </FormSection>

      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
