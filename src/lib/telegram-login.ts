/**
 * Hands a GitHub sign-in over from the browser to the Telegram Mini App (see src/telegram.ts).
 *
 * Telegram's built-in browser blocks the sign-in popup, so the user signs in with the normal browser
 * and the GitHub token travels back in the bot's link (t.me/<bot>?startapp=<code>). The link passes
 * through the browser history and Telegram, so the token is encrypted: the Mini App makes a key pair
 * for each sign-in, only the public key leaves it, and the code is useless without the private one.
 * It also means the app accepts only a sign-in it has asked for itself.
 *
 * Code: PREFIX + base64url(one-time public key (65) | IV (12) | AES-GCM ciphertext).
 */

/** Telegram's limit for the startapp parameter (letters, digits, "_" and "-"). */
export const MAX_START_PARAM = 512;

const PREFIX = 'login-';
const KEY_BYTES = 65;
const IV_BYTES = 12;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

export interface LoginKey {
  /** Goes into the address of the sign-in page (base64url). */
  publicKey: string;
  privateKey: JsonWebKey;
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

/** An uncompressed P-256 point: 65 bytes, the first one is 4. */
export function isPublicKey(text: string | null): text is string {
  return !!text && /^B[A-Za-z0-9_-]{86}$/.test(text);
}

export function isLoginCode(text: string): boolean {
  return text.startsWith(PREFIX) && text.length <= MAX_START_PARAM && /^[A-Za-z0-9_-]+$/.test(text);
}

export async function createLoginKey(): Promise<LoginKey> {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  return {
    publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

async function sharedKey(privateKey: CryptoKey, publicKey: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, usage: 'encrypt' | 'decrypt') {
  const peer = await crypto.subtle.importKey('raw', publicKey, CURVE, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, privateKey, 256);
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  const info = new TextEncoder().encode('kanban-telegram-login');
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

/** Browser side: encrypts the token for the Mini App that asked for the sign-in. */
export async function sealToken(publicKey: string, token: string): Promise<string> {
  const once = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const oncePublic = new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await sharedKey(once.privateKey, fromBase64Url(publicKey), oncePublic, 'encrypt');
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token)));
  const code = PREFIX + toBase64Url(new Uint8Array([...oncePublic, ...iv, ...sealed]));
  if (code.length > MAX_START_PARAM) throw new Error('The sign-in code is too long for a Telegram link');
  return code;
}

/** Mini App side: the token, or an error if the code was made for another key or changed on the way. */
export async function openToken(privateKey: JsonWebKey, code: string): Promise<string> {
  const bytes = fromBase64Url(code.slice(PREFIX.length));
  const oncePublic = bytes.slice(0, KEY_BYTES);
  const own = await crypto.subtle.importKey('jwk', privateKey, CURVE, false, ['deriveBits']);
  const key = await sharedKey(own, oncePublic, oncePublic, 'decrypt');
  const iv = bytes.slice(KEY_BYTES, KEY_BYTES + IV_BYTES);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.slice(KEY_BYTES + IV_BYTES)));
}
