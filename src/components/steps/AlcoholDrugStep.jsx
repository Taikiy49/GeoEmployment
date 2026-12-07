import React from 'react';
import FormSection from '../app/FormSection';
import NavigationButtons from '../app/NavigationButtons';
import DocumentEditor from '../app/DocumentEditor';

export default function AlcoholDrugStep({ formData, setFormData, onNext, onBack }) {
  return (
    <div>
      <FormSection
        headingLevel={2}
        title="Agreement to Comply with Geolabs, Inc. Alcohol &amp; Drug Testing Program"
        description="To be completed by all applicants for all positions. Please review the statement below and sign to acknowledge your understanding and agreement."
      >
        <DocumentEditor documentKey="alcohol-drug-agreement" formData={formData} setFormData={setFormData} />
      </FormSection>
      <NavigationButtons onBack={onBack} onNext={onNext} />
    </div>
  );
}
