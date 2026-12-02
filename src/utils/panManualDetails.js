// Gender and pincode normally come from the PAN record (the primary PAN vendor returns them), so the wizards
// do not ask for them. The fallback PAN vendor (Signzy) returns no gender ever, and a pincode only for a
// GST-registered PAN (the GST principal place of business). So whenever it served a PAN the user must type
// what is missing. This file decides, for one person (primary applicant or co-applicant), which of the two
// inputs to show and whether anything is still missing. The server says which fields the vendor lacked, as
// `{ gender: boolean, pincode: boolean }`:
//   - GET  /external/pan/provider-status   -> manual_fields for the admin-configured primary vendor (both, when it
//                                             is the fallback one: nothing is known about the PAN yet)
//   - POST /consent/request(-self) result  -> pan_manual_fields   (what the vendor that just served this PAN lacked)
//   - POST /external/pan/verify result     -> manual_fields
// A verified person who is still missing either value also gets that input, whatever any flag says, so a record
// with a blank pincode can never silently block (or slip through) the journey.

export const PINCODE_RE = /^\d{6}$/;
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'];

// 4th PAN character P = an individual; only an individual has a gender (and only an individual gets a bureau pull).
export const isIndividualPan = (pan) => String(pan || '').trim().toUpperCase()[3] === 'P';

// Server `{gender, pincode}` -> what the wizards keep per person: that object, or false when nothing is asked.
export const normalizeManualFields = (fields) => (
  fields && (fields.gender || fields.pincode) ? { gender: !!fields.gender, pincode: !!fields.pincode } : false
);

/**
 * @param {object} p
 * @param {string}  p.pan
 * @param {?{gender:boolean,pincode:boolean}|false} p.manual  fields the vendor that served (or will serve) this PAN lacks
 * @param {boolean} p.verified    PAN verification already succeeded for this person
 * @param {string}  p.gender
 * @param {string}  p.pincode
 * @returns {{ show: boolean, showPincode: boolean, showGender: boolean, missing: boolean }}
 *   show        render the inputs component at all
 *   showPincode render the pincode input
 *   showGender  render the gender dropdown (individual PANs only)
 *   missing     something shown is empty/invalid -> block "Save & Next"
 */
export function manualDetailsState({ pan, manual, verified, gender, pincode }) {
  // Until the 4th PAN character is typed nobody knows if this is an individual, so the gender dropdown is
  // already on screen (before the consent button) when the vendor is known to lack it; it only goes away once
  // the PAN shows a non-individual (company, firm...) holder.
  const panTyped = String(pan || '').trim().length >= 4;
  const individual = isIndividualPan(pan);
  const genderApplies = individual || !panTyped;
  const pincodeMissing = !PINCODE_RE.test(String(pincode || '').trim());
  const genderMissing = individual && !GENDERS.includes(String(gender || '').trim().toUpperCase());
  const showPincode = !!(manual && manual.pincode) || (!!verified && pincodeMissing);
  const showGender = genderApplies && (!!(manual && manual.gender) || (individual && !!verified && genderMissing));
  return {
    show: showPincode || showGender,
    showPincode,
    showGender,
    missing: (showPincode && pincodeMissing) || (showGender && genderMissing),
  };
}

export const manualDetailsMessage = ({ showPincode, showGender }, who = '') => {
  const suffix = who ? ` for ${who}` : '';
  if (showPincode && showGender) return `Please enter the pincode and select the gender${suffix}.`;
  if (showGender) return `Please select the gender${suffix}.`;
  return `Please enter a valid 6-digit pincode${suffix}.`;
};
