import React from 'react';
import FormField from './ui/FormField';
import CustomSelect from './CustomSelect';

// Pincode and/or Gender typed by the user when the PAN vendor that served the lookup does not return them
// (a GST-registered PAN already has its pincode; no PAN has a gender). Rendered by both onboarding wizards for
// the primary applicant and every co-applicant; which inputs show is decided by panManualDetails.manualDetailsState,
// never here.
const PanManualDetailsFields = ({ idPrefix, pincode, gender, showPincode, showGender, onPincodeChange, onPincodeBlur, onGenderChange, style }) => (
  <div className="grid-2" style={{ marginBottom: 24, ...style }}>
    {showPincode && (
      <FormField
        label="Pincode"
        name={`${idPrefix}pincode`}
        required
        hint="Not available from the PAN record. Enter the applicant's residential pincode."
      >
        <input
          type="text"
          inputMode="numeric"
          value={pincode || ''}
          onChange={(e) => onPincodeChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onBlur={onPincodeBlur}
          className="form-control"
          placeholder="e.g. 400004"
          maxLength={6}
        />
      </FormField>
    )}

    {showGender && (
      <FormField label="Gender" name={`${idPrefix}gender`} required>
        <CustomSelect className="form-control" value={gender || ''} onChange={(e) => onGenderChange(e.target.value)}>
          <option value="" disabled>Select gender</option>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
          <option value="OTHER">Other</option>
        </CustomSelect>
      </FormField>
    )}
  </div>
);

export default PanManualDetailsFields;
