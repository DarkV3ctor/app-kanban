/**
 * Hands a GitHub sign-in over from the browser to the Telegram Mini App (see src/telegram.ts).
 *
 * GitHub sends the browser back to the site with a one-time code, which travels on to the Mini App
 * in the bot's link (t.me/<bot>?startapp=…). That link passes through Telegram and the browser
 * history, so the code is encrypted with a key made from the sign-in's `state`: a random value known
 * only to the Mini App that started the sign-in and to the page GitHub returned to. It also means the
 * Mini App accepts only a sign-in it has started itself.
 */

/** Telegram's limit for the startapp parameter (letters, digits, "_" and "-"). */
export const MAX_START_PARAM = 512;

const PREFIX = 'login-';
const IV_BYTES = 12;

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

/**
 * The `state` of a GitHub sign-in address that returns to `callback`, or null for any other address.
 * GitHub refuses an app that does not own the callback, so such an address is safe to forward to.
 */
export function signInState(authUri: string, callback: string): string | null {
  if (!URL.canParse(authUri)) return null;
  const url = new URL(authUri);
  const ours = url.origin === 'https://github.com' && url.pathname === '/login/oauth/authorize' && url.searchParams.get('redirect_uri') === callback;
  return ours ? url.searchParams.get('state') || null : null;
}

export function isSealedCode(text: string): boolean {
  return text.startsWith(PREFIX) && text.length <= MAX_START_PARAM && /^[A-Za-z0-9_-]+$/.test(text);
}

async function stateKey(state: string, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(state), 'HKDF', false, ['deriveKey']);
  const params = { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc.encode('kanban-telegram-login') };
  return crypto.subtle.deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

/** Browser side: the start parameter for the bot's link. */
export async function sealCode(state: string, code: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await stateKey(state, 'encrypt'), new TextEncoder().encode(code));
  const out = PREFIX + toBase64Url(new Uint8Array([...iv, ...new Uint8Array(sealed)]));
  if (out.length > MAX_START_PARAM) throw new Error('The sign-in code is too long for a Telegram link');
  return out;
}

/** Mini App side: the code, or an error if it belongs to another sign-in or was changed on the way. */
export async function openCode(state: string, sealed: string): Promise<string> {
  const bytes = fromBase64Url(sealed.slice(PREFIX.length));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, IV_BYTES) }, await stateKey(state, 'decrypt'), bytes.slice(IV_BYTES));
  return new TextDecoder().decode(plain);
}
