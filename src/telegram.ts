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
 *
 * The site opened from its icon on an iPhone's Home Screen signs in the same way: there the GitHub
 * window cannot hand its result back either. But the page goes to GitHub itself and GitHub returns to
 * that same page, so step 3 is not needed.
 */

type ReceiveEvent = (type: string, data?: unknown) => void;

declare global {
  interface Window {
    TelegramWebviewProxy?: { postEvent(type: string, data: string): void };
    // How the Telegram apps call back; which of the three depends on the platform.
    Telegram?: { WebView: { receiveEvent: ReceiveEvent } };
    TelegramGameProxy?: { receiveEvent: ReceiveEvent };
    TelegramGameProxy_receiveEvent?: ReceiveEvent;
  }
}

/** Telegram's version; set for the lifetime of the Mini App: a reload no longer has its launch parameters. */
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
/** The version of the Mini App protocol: 6.1 is the first with the Back button. */
let version = 0;
let sealedCode: string | null = null;
/** GitHub's answer to this page itself (on the Home Screen). */
let directResult: { state: string; code: string } | null = null;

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
  let launchVersion = launch.get('tgWebAppVersion');
  try {
    if (launchVersion) sessionStorage.setItem(TELEGRAM_KEY, launchVersion);
    else launchVersion = sessionStorage.getItem(TELEGRAM_KEY);
  } catch {
    /* storage unavailable: after a reload this is a normal page */
  }
  if (!launchVersion) return;
  active = true;
  version = parseFloat(launchVersion) || 0;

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
  window.Telegram = { WebView: { receiveEvent } };
  window.TelegramGameProxy = { receiveEvent };
  window.TelegramGameProxy_receiveEvent = receiveEvent;
  postEvent('web_app_request_safe_area');
  postEvent('web_app_request_content_safe_area');
  // Otherwise dragging a card or scrolling a dialog down would pull the whole app closed.
  postEvent('web_app_setup_swipe_behavior', { allow_vertical_swipe: false });
}

// ---- The Mini App as a phone app ---------------------------------------------

let onBack: (() => void) | null = null;

function receiveEvent(type: string, data?: unknown) {
  if (type === 'back_button_pressed') onBack?.();
  // Parts of the page under the notch, the home bar or Telegram's own buttons (see styles-phone.css).
  else if (type === 'safe_area_changed') setInsets('--tg-safe', data);
  else if (type === 'content_safe_area_changed') setInsets('--tg-content-safe', data);
}

function setInsets(name: string, data: unknown) {
  const insets = data as Partial<Record<'top' | 'bottom', number>> | undefined;
  for (const side of ['top', 'bottom'] as const) document.documentElement.style.setProperty(`${name}-${side}`, `${Number(insets?.[side]) || 0}px`);
}

/** Whether Telegram shows the Back button in its header, so the page needs none of its own. */
export function hasTelegramBack(): boolean {
  return active && version >= 6.1;
}

/** Shows Telegram's Back button (on Android also the system one) while there is somewhere to go back to. */
export function setTelegramBack(handler: (() => void) | null) {
  if (!active) return;
  if (!!handler !== !!onBack) postEvent('web_app_setup_back_button', { is_visible: !!handler });
  onBack = handler;
}

/**
 * Paints what surrounds the page in the colours of the current design: Telegram's header and
 * background, or the iPhone's status bar when the site was opened from the Home Screen.
 */
export function syncSystemColors() {
  if (!active && !isHomeScreen()) return;
  const page = getComputedStyle(document.body).backgroundColor;
  const bar = document.querySelector('.topbar');
  const header = hex(page, bar && getComputedStyle(bar).backgroundColor);
  if (!active) return setThemeColor(header);
  postEvent('web_app_set_header_color', { color: header });
  postEvent('web_app_set_background_color', { color: hex(page) });
  postEvent('web_app_set_bottom_bar_color', { color: hex(page) });
}

function setThemeColor(color: string) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  meta.content = color;
}

/** The colours laid over each other, as the #rrggbb that Telegram takes. */
function hex(...colors: (string | null)[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const c = canvas.getContext('2d')!;
  for (const color of colors) {
    if (!color) continue;
    c.fillStyle = color;
    c.fillRect(0, 0, 1, 1);
  }
  return '#' + [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** A light tap, when a card is picked up. */
export function hapticTap() {
  if (active) postEvent('web_app_trigger_haptic_feedback', { type: 'impact', impact_style: 'light' });
}

/** Whether GitHub sign-in has to go through the normal browser. */
export function needsBrowserSignIn(): boolean {
  return active && !!config.telegramBot;
}

/** Opened from the icon on an iPhone's or iPad's Home Screen (only Safari has this property). */
export function isHomeScreen(): boolean {
  return !active && (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** The site's own address: where GitHub returns to. Must be a callback URL of the GitHub OAuth app. */
export function callbackUrl(): string {
  return new URL('./', location.origin + location.pathname).href;
}

// ---- In the Mini App and on the Home Screen ------------------------------------

/** The sign-in started here and not finished yet. Pressing the button again continues the same one. */
export function pendingSignIn(): PendingSignIn | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as (PendingSignIn & { at: number }) | null;
    return p && signInState(p.authUri, callbackUrl()) && Math.abs(Date.now() - p.at) < PENDING_TTL ? p : null;
  } catch {
    return null;
  }
}

/** Goes to GitHub: in the normal browser from the Mini App, in this same page on the Home Screen. */
export function openGitHubSignIn({ authUri, sessionId }: PendingSignIn) {
  localStorage.setItem(PENDING_KEY, JSON.stringify({ authUri, sessionId, at: Date.now() }));
  // Through this site rather than straight to GitHub: phones hand links to github.com over to the GitHub app.
  const url = new URL(callbackUrl());
  url.searchParams.set(FORWARD_PARAM, authUri);
  if (active) postEvent('web_app_open_link', { url: url.href });
  else location.assign(url);
}

/** Whether this page was opened with the result of a sign-in. */
export function hasSignInResult(): boolean {
  return sealedCode !== null || directResult !== null;
}

/** What Firebase needs to finish the sign-in; null if the link is old or belongs to another sign-in. */
export async function takeSignInResult(): Promise<{ requestUri: string; sessionId: string } | null> {
  const pending = pendingSignIn();
  const state = pending && signInState(pending.authUri, callbackUrl());
  if (!pending || !state) return null;
  let code: string | null = null;
  if (directResult) code = directResult.state === state ? directResult.code : null;
  else if (sealedCode) code = await openCode(state, sealedCode).catch(() => null);
  if (!code) return null;
  // GitHub's code works once, so the next attempt has to start over, whatever comes of this one.
  localStorage.removeItem(PENDING_KEY);
  return { requestUri: `${callbackUrl()}?${new URLSearchParams({ code, state })}`, sessionId: pending.sessionId };
}

// ---- In the normal browser ---------------------------------------------------

/** Opened by openGitHubSignIn(): goes on to GitHub. */
export function forwardToGitHub(): boolean {
  const authUri = (config.telegramBot || isHomeScreen()) && !active ? new URLSearchParams(location.search).get(FORWARD_PARAM) : null;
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

/** On the Home Screen, back from GitHub: keeps the code for takeSignInResult(). A refusal just shows the login page again. */
export function receiveDirectResult() {
  if (!isHomeScreen()) return;
  const q = new URLSearchParams(location.search);
  const state = q.get('state');
  const code = q.get('code');
  if (!state || !(code || q.has('error'))) return;
  history.replaceState(null, '', location.pathname);
  if (code) directResult = { state, code };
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
