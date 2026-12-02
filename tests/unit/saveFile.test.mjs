// Saving files on phones. Run with:  node --test tests/unit/saveFile.test.mjs
// Android gets a real download; iPhone gets the share sheet ("Save to Files") with a download fallback.
import test from 'node:test';
import assert from 'node:assert/strict';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

// A tiny browser: records every <a download> click and every share() call.
function installBrowser({ ua, share, canShare = () => true }) {
  const downloads = [];
  const shares = [];
  const anchors = [];
  const nav = { userAgent: ua, platform: ua.includes('iPhone') ? 'iPhone' : 'Linux armv81', maxTouchPoints: 5 };
  if (share) {
    nav.share = async (data) => { shares.push(data); return share(data); };
    nav.canShare = canShare;
  }
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  globalThis.window = { matchMedia: () => ({ matches: true }), open: () => null };
  globalThis.document = {
    body: { appendChild: (a) => anchors.push(a) },
    createElement: () => ({ style: {}, click() { downloads.push({ name: this.download, href: this.href }); }, remove() {} }),
  };
  const created = [];
  URL.createObjectURL = (b) => { created.push(b); return `blob:test/${created.length}`; };
  URL.revokeObjectURL = () => {};
  return { downloads, shares, created };
}

const { saveBlob, safeFileName, fileNameFromDisposition, isIOS } = await import('../../src/utils/saveFile.js');

test('file names are safe on every OS and keep their extension', () => {
  assert.equal(safeFileName('Case 12/Loan: Summary?.xlsx'), 'Case 12-Loan- Summary-.xlsx');
  assert.equal(safeFileName('  ..hidden.pdf '), 'hidden.pdf');
  assert.equal(safeFileName(''), 'download');
  assert.equal(safeFileName(null, 'x.pdf'), 'x.pdf');
});

test('file name comes from Content-Disposition (UTF-8 form first, then plain, then fallback)', () => {
  assert.equal(fileNameFromDisposition("attachment; filename*=UTF-8''Case%201%20Report.xlsx", 'f'), 'Case 1 Report.xlsx');
  assert.equal(fileNameFromDisposition('attachment; filename="a b.pdf"', 'f'), 'a b.pdf');
  assert.equal(fileNameFromDisposition('', 'fallback.pdf'), 'fallback.pdf');
});

test('Android: a real download with the right name, no share sheet', async () => {
  const b = installBrowser({ ua: ANDROID, share: async () => {} });
  assert.equal(isIOS(), false);
  const out = await saveBlob(new Blob(['x'], { type: 'application/pdf' }), 'Report.pdf');
  assert.equal(out, 'downloaded');
  assert.deepEqual(b.downloads.map((d) => d.name), ['Report.pdf']);
  assert.equal(b.shares.length, 0);
});

test('iPhone: the share sheet gets a named, typed file (so it can be saved to Files)', async () => {
  const b = installBrowser({ ua: IPHONE, share: async () => {} });
  assert.equal(isIOS(), true);
  const out = await saveBlob(new Blob(['%PDF-1.4'], { type: 'application/octet-stream' }), 'Bureau Report.pdf');
  assert.equal(out, 'shared');
  const file = b.shares[0].files[0];
  assert.equal(file.name, 'Bureau Report.pdf');
  assert.equal(file.type, 'application/pdf'); // octet-stream is corrected from the extension
  assert.equal(b.downloads.length, 0);
});

test('iPhone: a refused share (tap too old) falls back to a normal download', async () => {
  const b = installBrowser({ ua: IPHONE, share: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } });
  const out = await saveBlob(new Blob(['x']), 'a.xlsx');
  assert.equal(out, 'downloaded');
  assert.deepEqual(b.downloads.map((d) => d.name), ['a.xlsx']);
});

test('iPhone: closing the share sheet is not an error and triggers nothing else', async () => {
  const b = installBrowser({ ua: IPHONE, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } });
  const out = await saveBlob(new Blob(['x']), 'a.pdf');
  assert.equal(out, 'cancelled');
  assert.equal(b.downloads.length, 0);
});

test('iPhone that cannot share files still downloads', async () => {
  const b = installBrowser({ ua: IPHONE, share: async () => {}, canShare: () => false });
  const out = await saveBlob(new Blob(['x']), 'a.pdf');
  assert.equal(out, 'downloaded');
  assert.equal(b.shares.length, 0);
  assert.equal(b.downloads.length, 1);
});
