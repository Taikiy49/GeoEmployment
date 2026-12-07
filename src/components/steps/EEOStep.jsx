import React from 'react';
import FormSection from '../app/FormSection';
import NavigationButtons from '../app/NavigationButtons';
import DocumentEditor from '../app/DocumentEditor';

export default function EEOStep({ formData, setFormData, onNext, onBack }) {
  return (
    <div>
      <FormSection
        headingLevel={2}
        title="EEO Voluntary Self-Identification Survey"
        description="This information is collected for federal EEO-1 reporting purposes only. It is voluntary and will not affect your opportunity for employment. You may leave any question unanswered."
      >
        <DocumentEditor documentKey="eeo-survey" formData={formData} setFormData={setFormData} />
      </FormSection>
      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
