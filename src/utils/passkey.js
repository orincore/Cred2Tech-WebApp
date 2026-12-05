// Passkeys through the browser's own WebAuthn API (no library). The server sends its options with binary fields as base64url text;
// these helpers turn them into what navigator.credentials wants and turn the device's answer back into JSON the server verifies.

export const passkeysSupported = () =>
  typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials
  && typeof navigator.credentials.create === 'function' && typeof navigator.credentials.get === 'function';

const toBuf = (b64url) => {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const bin = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out.buffer;
};
const toB64url = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** A readable default name such as "Chrome on Mac", so a list of passkeys tells the person which device each one is. */
export const defaultPasskeyName = () => {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'device';
  return `${browser} on ${os}`;
};

/** True when the person closed or refused the device prompt (not an error worth shouting about). */
export const isPasskeyCancel = (err) => err && (err.name === 'NotAllowedError' || err.name === 'AbortError');

/** A short, friendly reason for a failed device prompt. */
export const passkeyErrorMessage = (err) => {
  if (isPasskeyCancel(err)) return 'The passkey prompt was cancelled or timed out.';
  if (err && err.name === 'InvalidStateError') return 'This device already has a passkey for your account.';
  if (err && err.name === 'SecurityError') return 'Passkeys cannot be used on this web address.';
  if (err && err.name === 'NotSupportedError') return 'This device does not support passkeys.';
  return null;
};

/** Runs the "create a passkey" device prompt for the server's registration options. Returns the JSON answer. */
export async function createPasskey(options) {
  const publicKey = {
    ...options,
    challenge: toBuf(options.challenge),
    user: { ...options.user, id: toBuf(options.user.id) },
    excludeCredentials: (options.excludeCredentials || []).map((c) => ({ ...c, id: toBuf(c.id) })),
  };
  const cred = await navigator.credentials.create({ publicKey });
  if (!cred) throw Object.assign(new Error('cancelled'), { name: 'NotAllowedError' });
  return {
    id: cred.id,
    rawId: toB64url(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment || undefined,
    clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
    response: {
      clientDataJSON: toB64url(cred.response.clientDataJSON),
      attestationObject: toB64url(cred.response.attestationObject),
      transports: cred.response.getTransports ? cred.response.getTransports() : [],
    },
  };
}

/** Runs the "sign with your passkey" device prompt for the server's authentication options. Returns the JSON answer. */
export async function getPasskey(options) {
  const publicKey = {
    ...options,
    challenge: toBuf(options.challenge),
    allowCredentials: (options.allowCredentials || []).map((c) => ({ ...c, id: toBuf(c.id) })),
  };
  const cred = await navigator.credentials.get({ publicKey });
  if (!cred) throw Object.assign(new Error('cancelled'), { name: 'NotAllowedError' });
  return {
    id: cred.id,
    rawId: toB64url(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment || undefined,
    clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
    response: {
      clientDataJSON: toB64url(cred.response.clientDataJSON),
      authenticatorData: toB64url(cred.response.authenticatorData),
      signature: toB64url(cred.response.signature),
      userHandle: cred.response.userHandle ? toB64url(cred.response.userHandle) : undefined,
    },
  };
}
