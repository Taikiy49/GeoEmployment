import React from 'react';

export default function FormSection({ title, description, children, className = '', headingLevel = 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={`space-y-5 ${className}`}>
      {(title || description) && (
        <div className="pb-4 border-b border-slate-200">
          {title && (
            <Heading className="text-xl sm:text-2xl font-semibold text-brand tracking-tight">{title}</Heading>
          )}
          {description && (
            <p className="text-base text-brand-muted mt-2 leading-relaxed max-w-[70ch]">{description}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
