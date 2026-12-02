// One place that saves / opens a file the app has fetched (reports, invoices, Excel, PDFs, zips), so it behaves
// the same in every browser and in the installed app:
//
//   - Android (Chrome / installed app): a real download, so the file lands in Downloads with the system notification.
//   - iPhone / iPad (Safari / installed app): the native share sheet with "Save to Files" first (the only way the file
//     is really *kept* and not just shown inside the web app), then a normal download if the browser refuses.
//   - Desktop: a normal download.
//
// The blob URL is kept alive for a minute: revoking it straight after click() can cut a large file short on a slow phone.

const UNSAFE_NAME = /[\\/:*?"<>|\u0000-\u001f]+/g;

const MIME_BY_EXT = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  zip: 'application/zip',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  json: 'application/json',
  txt: 'text/plain',
};

export const isIOS = () => {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
};

export const isTouchDevice = () => {
  if (typeof window === 'undefined') return false;
  return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
};

/** A file name that every OS accepts, keeping the extension. */
export function safeFileName(name, fallback = 'download') {
  const cleaned = String(name || '').replace(UNSAFE_NAME, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  return cleaned || fallback;
}

function mimeFor(fileName, blob) {
  if (blob && blob.type && blob.type !== 'application/octet-stream') return blob.type;
  const ext = String(fileName).split('.').pop().toLowerCase();
  return MIME_BY_EXT[ext] || (blob && blob.type) || 'application/octet-stream';
}

function downloadViaLink(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60000);
}

/**
 * Saves a Blob the app already holds. Resolves to 'shared' | 'downloaded' | 'cancelled'; never throws for a cancelled share.
 * Call it from the click handler's own async flow (the browser only allows a share while the tap is still "fresh"),
 * and it falls back to a plain download when it is not.
 */
export async function saveBlob(blob, fileName, { share = true } = {}) {
  const name = safeFileName(fileName);
  const type = mimeFor(name, blob);
  const typed = blob.type === type ? blob : new Blob([blob], { type });

  if (share && isIOS() && typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([typed], name, { type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return 'shared';
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled'; // the person closed the share sheet on purpose
      // NotAllowedError (tap too old) or anything else: fall through to a normal download
    }
  }

  downloadViaLink(typed, name);
  return 'downloaded';
}

/** File name from a Content-Disposition header (RFC 5987 first, then the plain form). */
export function fileNameFromDisposition(disposition, fallback) {
  const header = String(disposition || '');
  const utf8 = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (utf8) { try { return decodeURIComponent(utf8); } catch { /* use the plain form */ } }
  return header.match(/filename="?([^";]+)"?/i)?.[1] || fallback;
}

/**
 * Opens a file for reading in its own tab / viewer. On phones a tab opened *after* an await is blocked (iOS) or lands on a
 * dead page (installed app), so the tab is opened first, inside the tap, and pointed at the file once it arrives.
 * Usage:   const viewer = openViewer();   const blob = await fetch...;   viewer.show(blob, 'name.pdf');   (viewer.fail() on error)
 */
export function openViewer() {
  const win = isTouchDevice() ? window.open('', '_blank') : null;
  if (win) { try { win.document.title = 'Loading…'; win.document.body.style.cssText = 'margin:0;font:16px system-ui;display:flex;align-items:center;justify-content:center;height:100vh;color:#475569'; win.document.body.textContent = 'Loading document…'; } catch { /* cross-origin: ignore */ } }
  return {
    show(blob, fileName) {
      const url = URL.createObjectURL(blob);
      let target = win;
      if (!target || target.closed) target = window.open(url, '_blank'); // desktop, or the early tab was blocked
      else target.location.href = url;
      if (!target) { saveBlob(blob, fileName || 'document'); }          // pop-ups blocked entirely: keep the file instead
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    },
    fail() { try { if (win && !win.closed) win.close(); } catch { /* ignore */ } },
  };
}
