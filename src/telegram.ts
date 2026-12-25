import { config } from './config';
import { createLoginKey, isLoginCode, isPublicKey, openToken, type LoginKey } from './lib/telegram-login';

/**
 * The app opened as a Telegram Mini App (from the bot's button). Talks to Telegram directly, the way
 * telegram-web-app.js does, so the Content Security Policy needs no scripts from telegram.org.
 */

declare global {
  interface Window {
    TelegramWebviewProxy?: { postEvent(type: string, data: string): void };
  }
}

/** Set for the lifetime of the Mini App: a reload no longer has Telegram's launch parameters. */
export const TELEGRAM_KEY = 'kb-telegram';
const LOGIN_KEY = 'kb-tg-login';
const LOGIN_TTL = 15 * 60_000;
const LOGIN_PARAM = 'tg-login';

let active = false;
let loginCode: string | null = null;

function postEvent(type: string, data: unknown = '') {
  window.TelegramWebviewProxy?.postEvent(type, JSON.stringify(data));
}

/** Reads Telegram's launch parameters and removes them from the address. Runs before the app renders. */
export function initTelegram() {
  if (!window.TelegramWebviewProxy) return;
  // "#tgWebAppData=…&tgWebAppVersion=…", or "#/path?tgWebAppData=…" when the link has its own hash.
  const hash = location.hash.slice(1);
  const at = hash.indexOf('?');
  const launch = new URLSearchParams(hash.slice(at + 1));
  const url = new URL(location.href);
  try {
    if (launch.has('tgWebAppVersion')) sessionStorage.setItem(TELEGRAM_KEY, '1');
    active = launch.has('tgWebAppVersion') || sessionStorage.getItem(TELEGRAM_KEY) === '1';
  } catch {
    active = launch.has('tgWebAppVersion');
  }
  if (!active) return;

  const start =
    url.searchParams.get('tgWebAppStartParam') ?? launch.get('tgWebAppStartParam') ?? new URLSearchParams(launch.get('tgWebAppData') ?? '').get('start_param') ?? '';
  if (isLoginCode(start)) loginCode = start;
  if (launch.has('tgWebAppVersion')) {
    url.searchParams.delete('tgWebAppStartParam');
    url.hash = at > 0 ? hash.slice(0, at) : '/';
    history.replaceState(null, '', url);
  }
  postEvent('web_app_ready');
  postEvent('web_app_expand');
}

/** Whether GitHub sign-in has to go through the normal browser (see lib/telegram-login.ts). */
export function needsBrowserSignIn(): boolean {
  return active && !!config.telegramBot;
}

function savedLoginKey(): LoginKey | null {
  try {
    const k = JSON.parse(localStorage.getItem(LOGIN_KEY) ?? 'null') as (LoginKey & { at: number }) | null;
    return k && isPublicKey(k.publicKey) && Math.abs(Date.now() - k.at) < LOGIN_TTL ? k : null;
  } catch {
    return null;
  }
}

/** Mini App, step 1: opens the sign-in page in the browser. */
export async function openBrowserSignIn() {
  // Pressed twice: the same key, so that either of the opened pages can finish the sign-in.
  const key = savedLoginKey() ?? (await createLoginKey());
  localStorage.setItem(LOGIN_KEY, JSON.stringify({ ...key, at: Date.now() }));
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set(LOGIN_PARAM, key.publicKey);
  postEvent('web_app_open_link', { url: url.href });
}

/** Browser, step 2: the key of the Mini App that asked for the sign-in, or null on a normal visit. */
export function requestedLoginKey(): string | null {
  const key = config.telegramBot && !active ? new URLSearchParams(location.search).get(LOGIN_PARAM) : null;
  return isPublicKey(key) ? key : null;
}

/** Browser, step 3: links that open the bot's Mini App with the result (the app itself, and a web page as a fallback). */
export function returnLinks(code: string): { app: string; web: string } {
  return { app: `tg://resolve?domain=${config.telegramBot}&startapp=${code}`, web: `https://t.me/${config.telegramBot}?startapp=${code}` };
}

/** Mini App, step 4: whether this page was opened with the result of a sign-in. */
export function hasLoginCode(): boolean {
  return loginCode !== null;
}

/** The GitHub token of the finished sign-in; null if the code is old or was not made for this app. */
export async function takeLoginToken(): Promise<string | null> {
  const key = savedLoginKey();
  if (!loginCode || !key) return null;
  const token = await openToken(key.privateKey, loginCode).catch(() => null);
  // The key works once, so the link left in the browser history cannot be used again.
  if (token) localStorage.removeItem(LOGIN_KEY);
  return token;
}
