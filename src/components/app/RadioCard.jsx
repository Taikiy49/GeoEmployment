import React, { useId } from 'react';

/** A native radio keeps standard screen-reader and arrow-key behavior. */
export default function RadioCard({ name, value, label, description = null, selected, onChange }) {
  const id = useId();
  return (
    <label className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 text-left focus-within:ring-2 focus-within:ring-brand-focus focus-within:ring-offset-2 motion-safe:transition-colors ${
      selected ? 'border-brand bg-brand-accent/15 ring-1 ring-brand' : 'border-brand-line bg-white hover:border-brand-muted'
    }`}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={selected}
        onChange={onChange}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-description` : undefined}
        className="sr-only"
      />
      <span aria-hidden="true" className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${selected ? 'border-brand' : 'border-brand-muted'}`}>
        {selected && <span className="w-2 h-2 rounded-full bg-brand block" />}
      </span>
      <span className="flex flex-col">
        <span id={`${id}-label`} className="brand-label">{label}</span>
        {description && <span id={`${id}-description`} className="brand-support mt-0.5">{description}</span>}
      </span>
    </label>
  );
}
