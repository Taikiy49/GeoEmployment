import React, { useId, useLayoutEffect, useRef } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import MonthPicker from './MonthPicker';
import ApplicationDateField from './ApplicationDateField';

export default function FormField({
  label,
  hint = '',
  required = false,
  type = 'text',
  value,
  onChange,
  placeholder = '',
  options = [],
  rows = 3,
  className = '',
  disabled = false,
  name = undefined,
  maxLength = undefined,
  autoComplete = undefined,
}) {
  const generatedId = useId();
  const id = `field-${generatedId.replace(/:/g, '')}`;
  const hintId = hint ? `${id}-hint` : undefined;

  const textareaRef = useRef(null);
  useLayoutEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    const resize = () => {
      field.style.height = 'auto';
      field.style.height = `${Math.min(field.scrollHeight + 2, 360)}px`;
    };
    resize();
    const observer = new ResizeObserver(entries => {
      const width = String(entries[0].contentRect.width);
      if (width !== field.dataset.previousWidth) {
        field.dataset.previousWidth = width;
        resize();
      }
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [value, rows, type]);

  const inputClass = "w-full min-h-[52px] px-4 py-3 text-base rounded-lg border border-brand-line bg-white text-brand placeholder:text-brand-muted focus:outline-none focus:ring-2 focus:ring-brand-focus focus:border-brand-focus transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className={`min-w-0 max-w-full ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-brand mb-2">
          {label}
          {required && <span className="text-brand ml-1">*</span>}
        </label>
      )}

      {type === 'select' ? (
        <Select value={value || ''} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger id={id} aria-label={label} aria-required={required || undefined} aria-describedby={hintId} className="h-[52px] text-base rounded-lg border-brand-line bg-white text-brand focus:ring-2 focus:ring-brand-focus focus:border-brand-focus">
            <SelectValue placeholder={placeholder || 'Select…'} />
          </SelectTrigger>
          <SelectContent collisionPadding={12} className="rounded-lg border-brand-line bg-white text-brand shadow-lg motion-reduce:animate-none">
            {options?.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="min-h-11 cursor-pointer text-brand data-[highlighted]:bg-brand-soft data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-brand-focus data-[state=checked]:bg-brand-accent/25 data-[state=checked]:font-semibold">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : type === 'month' ? (
        <MonthPicker id={id} label={label} value={value} onChange={onChange} hintId={hintId} disabled={disabled} className={inputClass} />
      ) : type === 'date' ? (
        <ApplicationDateField id={id} label={label} name={name} value={value} onValueChange={onChange} disabled={disabled} required={required} aria-describedby={hintId} className={inputClass} />
      ) : type === 'textarea' ? (
        <textarea
          ref={textareaRef}
          id={id}
          name={name}
          maxLength={maxLength}
          autoComplete={autoComplete}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          wrap="soft"
          disabled={disabled}
          required={required}
          aria-describedby={hintId}
          className={`${inputClass} block min-w-0 max-w-full box-border whitespace-pre-wrap break-words resize-none overflow-y-auto`}
        />
      ) : (
        <input
          id={id}
          name={name}
          maxLength={maxLength}
          autoComplete={autoComplete}
          type={type}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-describedby={hintId}
          className={inputClass}
        />
      )}

      {hint && (
        <p id={hintId} className="text-xs text-brand-muted mt-2 leading-relaxed">{hint}</p>
      )}
    </div>
  );
}
