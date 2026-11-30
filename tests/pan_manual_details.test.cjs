const test = require('node:test');
const assert = require('node:assert/strict');
const { manualDetailsState, manualDetailsMessage, isIndividualPan } = require('../src/utils/panManualDetails.js');

const P = 'ABCPD1234E'; // individual
const C = 'ABCCD1234E'; // company

test('the normal vendor supplies both: nothing is shown, nothing blocks', () => {
  const s = manualDetailsState({ pan: P, manualFlag: false, verified: true, gender: 'FEMALE', pincode: '400004' });
  assert.deepEqual(s, { show: false, showGender: false, missing: false });
});

test('before verification, with the normal vendor, nothing is shown (the journey is unchanged)', () => {
  assert.equal(manualDetailsState({ pan: P, manualFlag: false, verified: false, gender: '', pincode: '' }).show, false);
});

test('the fallback vendor (flag) shows both inputs for an individual PAN and blocks until both are valid', () => {
  assert.deepEqual(manualDetailsState({ pan: P, manualFlag: true, verified: false, gender: '', pincode: '' }), { show: true, showGender: true, missing: true });
  assert.equal(manualDetailsState({ pan: P, manualFlag: true, verified: true, gender: 'MALE', pincode: '' }).missing, true);
  assert.equal(manualDetailsState({ pan: P, manualFlag: true, verified: true, gender: '', pincode: '400004' }).missing, true);
  assert.equal(manualDetailsState({ pan: P, manualFlag: true, verified: true, gender: 'MALE', pincode: '40000' }).missing, true, 'a 5-digit pincode is not valid');
  assert.equal(manualDetailsState({ pan: P, manualFlag: true, verified: true, gender: 'OTHER', pincode: '400004' }).missing, false);
  assert.equal(manualDetailsState({ pan: P, manualFlag: true, verified: true, gender: 'female', pincode: ' 400004 ' }).missing, false);
});

test('a company PAN has no gender: only the pincode is asked for', () => {
  assert.deepEqual(manualDetailsState({ pan: C, manualFlag: true, verified: true, gender: '', pincode: '' }), { show: true, showGender: false, missing: true });
  assert.equal(manualDetailsState({ pan: C, manualFlag: true, verified: true, gender: '', pincode: '400004' }).missing, false);
});

test('before the PAN is typed, only the pincode shows (gender depends on the 4th character)', () => {
  assert.deepEqual(manualDetailsState({ pan: '', manualFlag: true, verified: false, gender: '', pincode: '' }), { show: true, showGender: false, missing: true });
});

test('a verified person who still lacks a value gets the inputs even with no flag (a vendor record with a blank pincode)', () => {
  assert.deepEqual(manualDetailsState({ pan: P, manualFlag: false, verified: true, gender: 'MALE', pincode: '' }), { show: true, showGender: true, missing: true });
  assert.equal(manualDetailsState({ pan: P, manualFlag: false, verified: true, gender: '', pincode: '400004' }).missing, true);
});

test('messages say what to do', () => {
  assert.match(manualDetailsMessage({ showGender: true }), /pincode and select the gender/);
  assert.match(manualDetailsMessage({ showGender: false }, 'co-applicant X'), /6-digit pincode for co-applicant X/);
});

test('only the 4th PAN character P is an individual', () => {
  assert.equal(isIndividualPan('abcpd1234e'), true);
  for (const p of ['ABCCD1234E', 'ABCFD1234E', '', null, undefined]) assert.equal(isIndividualPan(p), false);
});
