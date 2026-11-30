// Gender and pincode normally come from the PAN record (the primary PAN vendor returns them), so the wizards
// do not ask for them. The fallback PAN vendor returns neither, so whenever IT served a PAN the user must type
// them in. This file decides, for one person (primary applicant or co-applicant), whether to show those inputs
// and whether anything is still missing. The server decides "which vendor served it" and tells us:
//   - GET  /external/pan/provider-status   -> manual_details_required for the admin-configured primary vendor
//   - POST /consent/request(-self) result  -> pan_details_manual   (the vendor that just served this PAN)
//   - POST /external/pan/verify result     -> manual_details_required
// A verified person who is still missing either value also gets the inputs, whatever any flag says, so a
// record with a blank pincode can never silently block (or slip through) the journey.

export const PINCODE_RE = /^\d{6}$/;
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'];

// 4th PAN character P = an individual; only an individual has a gender (and only an individual gets a bureau pull).
export const isIndividualPan = (pan) => String(pan || '').trim().toUpperCase()[3] === 'P';

/**
 * @param {object} p
 * @param {string}  p.pan
 * @param {boolean} p.manualFlag  the server said the vendor that served (or will serve) this PAN returns no gender/pincode
 * @param {boolean} p.verified    PAN verification already succeeded for this person
 * @param {string}  p.gender
 * @param {string}  p.pincode
 * @returns {{ show: boolean, showGender: boolean, missing: boolean }}
 *   show       render the inputs
 *   showGender render the gender dropdown (individual PANs only)
 *   missing    inputs are shown and at least one required value is empty/invalid -> block "Save & Next"
 */
export function manualDetailsState({ pan, manualFlag, verified, gender, pincode }) {
  const individual = isIndividualPan(pan);
  const pincodeMissing = !PINCODE_RE.test(String(pincode || '').trim());
  const genderMissing = individual && !GENDERS.includes(String(gender || '').trim().toUpperCase());
  const show = !!manualFlag || (!!verified && (pincodeMissing || genderMissing));
  return { show, showGender: show && individual, missing: show && (pincodeMissing || genderMissing) };
}

export const manualDetailsMessage = ({ showGender }, who = '') => (
  showGender
    ? `Please enter the pincode and select the gender${who ? ` for ${who}` : ''}.`
    : `Please enter a valid 6-digit pincode${who ? ` for ${who}` : ''}.`
);
