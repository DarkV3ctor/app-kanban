import { config } from './config';
import { isSealedCode, openCode, sealCode, signInState } from './lib/telegram-login';

/**
 * The app opened as a Telegram Mini App (from the bot's button). Talks to Telegram directly, the way
 * telegram-web-app.js does, so the Content Security Policy needs no scripts from telegram.org.
 *
 * Signing in. Telegram's built-in browser blocks the GitHub window, and on iPhones Firebase's sign-in
 * page loses its state on the way back from GitHub. So neither is used here, and nothing has to be
 * remembered by the browser:
 *   1. the Mini App asks Firebase for a GitHub address (store.signIn) and opens it in the normal browser;
 *   2. GitHub returns to this site with a one-time code (the site is one of the OAuth app's callback URLs);
 *   3. that page links back to the bot with the code, encrypted (lib/telegram-login.ts);
 *   4. the Mini App opens with it and Firebase exchanges it for the sign-in.
 */

declare global {
  interface Window {
    TelegramWebviewProxy?: { postEvent(type: string, data: string): void };
  }
}

/** Set for the lifetime of the Mini App: a reload no longer has Telegram's launch parameters. */
export const TELEGRAM_KEY = 'kb-telegram';
const PENDING_KEY = 'kb-tg-login';
/** GitHub's codes live for 10 minutes; a little more for signing in there. */
const PENDING_TTL = 20 * 60_000;
const FORWARD_PARAM = 'tg-login';

interface PendingSignIn {
  authUri: string;
  sessionId: string;
}

let active = false;
let sealedCode: string | null = null;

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
  if (isSealedCode(start)) sealedCode = start;
  if (launch.has('tgWebAppVersion')) {
    url.searchParams.delete('tgWebAppStartParam');
    url.hash = at > 0 ? hash.slice(0, at) : '/';
    history.replaceState(null, '', url);
  }
  postEvent('web_app_ready');
  postEvent('web_app_expand');
}

/** Whether GitHub sign-in has to go through the normal browser. */
export function needsBrowserSignIn(): boolean {
  return active && !!config.telegramBot;
}

/** The site's own address: where GitHub returns to. Must be a callback URL of the GitHub OAuth app. */
export function callbackUrl(): string {
  return new URL('./', location.origin + location.pathname).href;
}

// ---- In the Mini App ---------------------------------------------------------

/** The sign-in started here and not finished yet. Pressing the button again continues the same one. */
export function pendingSignIn(): PendingSignIn | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as (PendingSignIn & { at: number }) | null;
    return p && signInState(p.authUri, callbackUrl()) && Math.abs(Date.now() - p.at) < PENDING_TTL ? p : null;
  } catch {
    return null;
  }
}

export function openBrowserSignIn({ authUri, sessionId }: PendingSignIn) {
  localStorage.setItem(PENDING_KEY, JSON.stringify({ authUri, sessionId, at: Date.now() }));
  // Through this site rather than straight to GitHub: phones hand links to github.com over to the GitHub app.
  const url = new URL(callbackUrl());
  url.searchParams.set(FORWARD_PARAM, authUri);
  postEvent('web_app_open_link', { url: url.href });
}

/** Whether this page was opened with the result of a sign-in. */
export function hasSignInResult(): boolean {
  return sealedCode !== null;
}

/** What Firebase needs to finish the sign-in; null if the link is old or belongs to another sign-in. */
export async function takeSignInResult(): Promise<{ requestUri: string; sessionId: string } | null> {
  const pending = pendingSignIn();
  const state = pending && signInState(pending.authUri, callbackUrl());
  if (!sealedCode || !pending || !state) return null;
  const code = await openCode(state, sealedCode).catch(() => null);
  if (!code) return null;
  // GitHub's code works once, so the next attempt has to start over, whatever comes of this one.
  localStorage.removeItem(PENDING_KEY);
  return { requestUri: `${callbackUrl()}?${new URLSearchParams({ code, state })}`, sessionId: pending.sessionId };
}

// ---- In the normal browser ---------------------------------------------------

/** Opened by the Mini App: goes on to GitHub. */
export function forwardToGitHub(): boolean {
  const authUri = config.telegramBot && !active ? new URLSearchParams(location.search).get(FORWARD_PARAM) : null;
  if (!authUri || !signInState(authUri, callbackUrl())) return false;
  location.replace(authUri);
  return true;
}

export interface GitHubReturn {
  /** Opens the bot's Mini App: directly, and through a web page if that does not work. */
  app: string;
  web: string;
  ok: boolean;
}

/** Back from GitHub: the links to the Mini App. Null on a normal visit. */
export function returnedFromGitHub(): Promise<GitHubReturn> | null {
  const q = new URLSearchParams(location.search);
  const state = q.get('state');
  const code = q.get('code');
  if (!config.telegramBot || active || !state || !(code || q.has('error'))) return null;
  // The code should not stay in the browser history.
  history.replaceState(null, '', location.pathname);
  const links = (start: string, ok: boolean): GitHubReturn => ({
    app: `tg://resolve?domain=${config.telegramBot}&startapp${start}`,
    web: `https://t.me/${config.telegramBot}?startapp${start}`,
    ok,
  });
  return code ? sealCode(state, code).then((s) => links('=' + s, true)) : Promise.resolve(links('', false));
}
