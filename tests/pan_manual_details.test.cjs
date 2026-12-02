const test = require('node:test');
const assert = require('node:assert/strict');
const { manualDetailsState, manualDetailsMessage, isIndividualPan, normalizeManualFields } = require('../src/utils/panManualDetails.js');

const P = 'ABCPD1234E'; // individual
const C = 'ABCCD1234E'; // company
const BOTH = { gender: true, pincode: true };

test('the normal vendor supplies both: nothing is shown, nothing blocks', () => {
  const s = manualDetailsState({ pan: P, manual: false, verified: true, gender: 'FEMALE', pincode: '400004' });
  assert.deepEqual(s, { show: false, showPincode: false, showGender: false, missing: false });
});

test('before verification, with the normal vendor, nothing is shown (the journey is unchanged)', () => {
  assert.equal(manualDetailsState({ pan: P, manual: false, verified: false, gender: '', pincode: '' }).show, false);
  assert.equal(manualDetailsState({ pan: P, manual: undefined, verified: false, gender: '', pincode: '' }).show, false);
});

test('fallback vendor, non-GST PAN (nothing returned): both inputs, blocked until both are valid', () => {
  assert.deepEqual(manualDetailsState({ pan: P, manual: BOTH, verified: false, gender: '', pincode: '' }), { show: true, showPincode: true, showGender: true, missing: true });
  assert.equal(manualDetailsState({ pan: P, manual: BOTH, verified: true, gender: 'MALE', pincode: '' }).missing, true);
  assert.equal(manualDetailsState({ pan: P, manual: BOTH, verified: true, gender: '', pincode: '400004' }).missing, true);
  assert.equal(manualDetailsState({ pan: P, manual: BOTH, verified: true, gender: 'MALE', pincode: '40000' }).missing, true, 'a 5-digit pincode is not valid');
  assert.equal(manualDetailsState({ pan: P, manual: BOTH, verified: true, gender: 'OTHER', pincode: '400004' }).missing, false);
  assert.equal(manualDetailsState({ pan: P, manual: BOTH, verified: true, gender: 'female', pincode: ' 400004 ' }).missing, false);
});

test('fallback vendor, GST-registered PAN: its pincode came from the GST address, so ONLY gender is asked', () => {
  const manual = { gender: true, pincode: false };
  assert.deepEqual(manualDetailsState({ pan: P, manual, verified: true, gender: '', pincode: '421503' }), { show: true, showPincode: false, showGender: true, missing: true });
  assert.deepEqual(manualDetailsState({ pan: P, manual, verified: true, gender: 'MALE', pincode: '421503' }), { show: true, showPincode: false, showGender: true, missing: false });
});

test('a company PAN has no gender: only a missing pincode is asked', () => {
  assert.deepEqual(manualDetailsState({ pan: C, manual: { gender: false, pincode: true }, verified: true, gender: '', pincode: '' }), { show: true, showPincode: true, showGender: false, missing: true });
  assert.equal(manualDetailsState({ pan: C, manual: BOTH, verified: true, gender: '', pincode: '400004' }).missing, false);
  assert.equal(manualDetailsState({ pan: C, manual: { gender: true, pincode: false }, verified: true, gender: '', pincode: '400004' }).show, false);
});

test('before the PAN is typed, the gender dropdown is already shown (it goes away only for a non-individual PAN)', () => {
  assert.deepEqual(manualDetailsState({ pan: '', manual: BOTH, verified: false, gender: '', pincode: '' }), { show: true, showPincode: true, showGender: true, missing: true });
  // what the server now answers before any lookup with the fallback vendor primary: gender only, no pincode
  const GENDER_ONLY = { gender: true, pincode: false };
  assert.deepEqual(manualDetailsState({ pan: '', manual: GENDER_ONLY, verified: false, gender: '', pincode: '' }), { show: true, showPincode: false, showGender: true, missing: false });
  assert.equal(manualDetailsState({ pan: 'ABC', manual: GENDER_ONLY, verified: false, gender: '', pincode: '' }).showGender, true);
  assert.equal(manualDetailsState({ pan: P, manual: GENDER_ONLY, verified: false, gender: '', pincode: '' }).showGender, true);
  assert.equal(manualDetailsState({ pan: C, manual: GENDER_ONLY, verified: false, gender: '', pincode: '' }).show, false, 'a company PAN has no gender');
});

test('a verified person who still lacks a value gets that input even with no flag (a record with a blank pincode)', () => {
  assert.deepEqual(manualDetailsState({ pan: P, manual: false, verified: true, gender: 'MALE', pincode: '' }), { show: true, showPincode: true, showGender: false, missing: true });
  assert.deepEqual(manualDetailsState({ pan: P, manual: false, verified: true, gender: '', pincode: '400004' }), { show: true, showPincode: false, showGender: true, missing: true });
});

test('the server flags are normalised: nothing asked becomes false', () => {
  assert.equal(normalizeManualFields({ gender: false, pincode: false }), false);
  assert.equal(normalizeManualFields(undefined), false);
  assert.equal(normalizeManualFields(null), false);
  assert.deepEqual(normalizeManualFields({ gender: true, pincode: false }), { gender: true, pincode: false });
  assert.deepEqual(normalizeManualFields({ gender: 1, pincode: 0 }), { gender: true, pincode: false });
});

test('messages say what to do', () => {
  assert.match(manualDetailsMessage({ showPincode: true, showGender: true }), /pincode and select the gender/);
  assert.match(manualDetailsMessage({ showPincode: false, showGender: true }), /select the gender/);
  assert.match(manualDetailsMessage({ showPincode: true, showGender: false }, 'co-applicant X'), /6-digit pincode for co-applicant X/);
});

test('only the 4th PAN character P is an individual', () => {
  assert.equal(isIndividualPan('abcpd1234e'), true);
  for (const p of ['ABCCD1234E', 'ABCFD1234E', '', null, undefined]) assert.equal(isIndividualPan(p), false);
});
