import React from 'react';
import { Search } from 'lucide-react';

export default function SearchField({ label, name, value, onChange, placeholder, className = '' }) {
  return (
    <div className={`relative min-w-0 self-start ${className}`}>
      <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4 text-brand-muted" />
      <input
        type="search"
        name={name}
        aria-label={label}
        autoComplete="off"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="brand-field block h-11 w-full min-w-0 ps-10 pe-3"
      />
    </div>
  );
}
