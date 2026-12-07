import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getApplicationDocument, normalizeCanPerformDuties } from '../../../shared/application-documents.js';
import ApplicationDateField from './ApplicationDateField';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import './document-editor.css';

let pdfModule;
async function getPdfModule() {
  pdfModule ||= import('pdfjs-dist').then(module => {
    module.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    return module;
  });
  return pdfModule;
}

function PdfPage({ pdf, number, children, onError }) {
  const canvas = useRef(null);
  useEffect(() => {
    let cancelled = false;
    let render;
    if (canvas.current) canvas.current.dataset.rendered = 'false';
    pdf.getPage(number).then(page => {
      if (cancelled || !canvas.current) return;
      const viewport = page.getViewport({ scale: 2 });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      render = page.render({ canvasContext: canvas.current.getContext('2d'), viewport });
      return render.promise.then(() => {
        if (!cancelled && canvas.current) canvas.current.dataset.rendered = 'true';
      });
    }).catch(error => {
      if (!cancelled && error.name !== 'RenderingCancelledException') onError();
    });
    return () => { cancelled = true; render?.cancel(); };
  }, [pdf, number, onError]);
  return <div className="document-paper-page" data-document-page={number}>
    <canvas ref={canvas} aria-hidden="true" />
    {children}
  </div>;
}

const boxStyle = box => ({ left: `${box.x / 612 * 100}%`, top: `${box.y / 792 * 100}%`, width: `${box.width / 612 * 100}%`, height: `${box.height / 792 * 100}%` });

export default function DocumentEditor({ documentKey, formData, setFormData, fieldKeys = undefined }) {
  const definition = getApplicationDocument(documentKey);
  const id = useId().replace(/:/g, '');
  const [transcript, setTranscript] = useState(null);
  const [loadedPdf, setLoadedPdf] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pdf = loadedPdf?.template === definition.template && loadedPdf?.attempt === attempt ? loadedPdf.document : null;
  const fields = definition.fields.filter(field => !fieldKeys || fieldKeys.includes(field.key));
  const update = (key, value) => setFormData(previous => ({ ...previous, [key]: value }));

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    setTranscript(null);
    setError('');
    fetch(definition.transcript, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Document text unavailable');
      return response.json();
    }).then(value => {
      if (!controller.signal.aborted) setTranscript(value);
    }).catch(() => {
      if (!controller.signal.aborted || !controller.signal.reason?.message?.includes('unmounted')) {
        setError('The document could not be loaded. Please retry. Your answers have not been lost.');
      }
    }).finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(new Error('unmounted')); };
  }, [definition.transcript, attempt]);

  useEffect(() => {
    let cancelled = false;
    let task;
    const controller = new AbortController();
    // Fetch the small, local template in full so PDF.js has no outstanding
    // streaming reader to reject when an applicant leaves this document.
    const destroy = () => { if (task) void task.destroy().catch(() => {}); };
    const timeout = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        controller.abort();
        setError('The PDF is taking too long to load. Please retry. Your answers are kept.');
        destroy();
      }
    }, 20000);
    Promise.all([
      getPdfModule(),
      fetch(definition.template, { signal: controller.signal }).then(response => {
        if (!response.ok) throw new Error('PDF unavailable');
        return response.arrayBuffer();
      }),
    ]).then(([module, data]) => {
      if (cancelled) return;
      task = module.getDocument({ data, isEvalSupported: false });
      return task.promise;
    }).then(value => { if (!cancelled && value) setLoadedPdf({ template: definition.template, attempt, document: value }); })
      .catch(() => { if (!cancelled) setError('The PDF could not be loaded. Please retry. Your answers are kept.'); })
      .finally(() => clearTimeout(timeout));
    // Release the PDF when the document changes, the editor unmounts, or the
    // applicant explicitly retries. Editing answers does not reload it.
    return () => { cancelled = true; clearTimeout(timeout); controller.abort(); destroy(); };
  }, [definition.template, attempt]);

  const renderError = React.useCallback(() => setError('The PDF could not be displayed. Please retry. Your answers are kept.'), []);

  function acknowledgmentField(field) {
    const fieldId = `${id}-${field.key}`;
    return <div key={field.key} data-document-field={field.key}>
      <label htmlFor={fieldId} className="document-acknowledgment">
        <input id={fieldId} name={field.key} type="checkbox" checked={Boolean(formData[field.key])} required={field.required} onChange={event => update(field.key, event.target.checked)} />
        <span>{field.label}{field.required && ' (required)'}</span>
      </label>
    </div>;
  }

  function paperField(field, pageNumber) {
    const active = fields.some(item => item.key === field.key);
    const fieldId = `${id}-${field.key}`;
    if (field.type === 'radio') return field.options.filter(option => option.rect.page === pageNumber).map(option => {
      const checked = formData[field.key] === option.value;
      // The original EEO gender field has no decline choice. Allow applicants to
      // withdraw an answer in place without adding a button or altering the PDF.
      const canUnselect = field.key === 'eeoGender';
      return <label key={option.value} style={boxStyle(option.rect)} className="document-paper-choice" data-document-field={active ? field.key : undefined}>
        <span className="sr-only">{field.label}: {option.label}</span>
        <input type="radio" name={fieldId} value={option.value} checked={checked} disabled={!active}
          onChange={() => update(field.key, option.value)}
          onClick={canUnselect && checked ? () => update(field.key, '') : undefined}
          onKeyDown={canUnselect && checked ? event => {
            if (event.key === ' ') {
              event.preventDefault();
              if (!event.repeat) update(field.key, '');
            }
          } : undefined}
          aria-label={option.label} aria-describedby={canUnselect ? `${id}-optional-gender-hint` : undefined}
        />
      </label>;
    });
    if (!field.rect || field.rect.page !== pageNumber) return null;
    const value = field.key === 'canPerformDuties' ? normalizeCanPerformDuties(formData[field.key]) : formData[field.key];
    if (!active) return <span key={field.key} style={boxStyle(field.rect)} className="document-paper-value">{field.type === 'checkbox' ? value ? field.trueText || 'X' : '' : value || ''}</span>;
    if (field.type === 'select') return (
      <div key={field.key} style={boxStyle(field.rect)} className="document-paper-field document-paper-select" data-document-field={field.key}>
        <label className="sr-only" htmlFor={fieldId}>{field.label}</label>
        <select id={fieldId} name={field.key} value={value || ''} required={field.required} onChange={event => update(field.key, event.target.value)}>
          <option value="">Select</option>
          {field.choices.map(choice => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      </div>
    );
    if (field.type === 'date') return (
      <div key={field.key} style={boxStyle(field.rect)} className="document-paper-field" data-document-field={field.key}>
        <label className="sr-only" htmlFor={fieldId}>{field.label}</label>
        <ApplicationDateField compact id={fieldId} name={field.key} label={field.label} value={value}
          onValueChange={next => update(field.key, next)} required={field.required} />
      </div>
    );
    return <div key={field.key} style={boxStyle(field.rect)} className={`document-paper-field ${field.type === 'checkbox' ? 'document-paper-boolean' : ''}`} data-document-field={field.key}>
      <label className="sr-only" htmlFor={fieldId}>{field.label}</label>
      <input id={fieldId} name={field.key} type={field.type} value={field.type === 'checkbox' ? undefined : formData[field.key] || ''} checked={field.type === 'checkbox' ? Boolean(formData[field.key]) : undefined}
        className={field.signature ? 'document-signature-input' : undefined}
        onChange={event => update(field.key, field.type === 'checkbox' ? event.target.checked : event.target.value)}
        required={field.required} maxLength={field.maxLength} autoComplete="off"
        />
    </div>;
  }

  return <section className="document-editor" aria-label={`${definition.label} document editor`}>
    {error && <div role="alert" className="document-load-error"><p>{error}</p><Button type="button" variant="outline" onClick={() => { setError(''); setAttempt(value => value + 1); }} className="min-h-11 mt-2">Retry document</Button></div>}
    {!transcript && !error && <div role="status" className="document-loading">Loading document…</div>}
    {transcript && <div className="sr-only" role="region" aria-label="Original document text">
      {transcript.pages.map((page, index) => <div key={index}>
        <h3 className="font-semibold mb-4">{definition.label}{transcript.pages.length > 1 ? ` — page ${index + 1}` : ''}</h3>
        {page.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex} className="mb-4">{paragraph}</p>)}
      </div>)}
    </div>}
    {pdf && fields.some(field => field.key === 'eeoGender') && <p id={`${id}-optional-gender-hint`} className="text-sm text-brand-muted">
      To leave gender unanswered after selecting an option, select it again.
    </p>}
    <div className="document-paper-scroll" tabIndex={0} role="region" aria-label={`${definition.label} original pages`}>
      {pdf ? Array.from({ length: pdf.numPages }, (_, index) => <PdfPage key={index} pdf={pdf} number={index + 1} onError={renderError}>
        {definition.fields.map(field => paperField(field, index))}
      </PdfPage>) : <div role="status" className="document-loading">{error ? 'Preview unavailable' : 'Loading PDF preview…'}</div>}
    </div>
    {transcript && fields.filter(field => !field.rect && field.type === 'checkbox').map(acknowledgmentField)}
  </section>;
}
