import React from 'react';

export default function FormSection({ title, description, children, className = '', headingLevel = 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={`space-y-5 ${className}`}>
      {(title || description) && (
        <div className="border-b border-brand-line pb-4">
          {title && (
            <Heading className="brand-section-title break-words">{title}</Heading>
          )}
          {description && (
            <p className="brand-copy mt-2 max-w-[70ch]">{description}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
