import React from 'react';
import FormSection from '../app/FormSection';
import NavigationButtons from '../app/NavigationButtons';
import DocumentEditor from '../app/DocumentEditor';

export default function VeteranStep({ formData, setFormData, onNext, onBack }) {
  return (
    <div>
      <FormSection
        headingLevel={2}
        title="Affirmative Action: Invitation to Self-Identify as a Protected Veteran (VEVRAA)"
        description="This information is collected for affirmative action reporting only. Your decision to self-identify is voluntary and will not affect your application or employment. You may leave this form unanswered."
      >
        <DocumentEditor documentKey="veteran-status" formData={formData} setFormData={setFormData} />
      </FormSection>
      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
