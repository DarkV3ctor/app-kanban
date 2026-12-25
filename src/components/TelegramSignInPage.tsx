import { useState } from 'react';
import type { Store } from '../store';
import { config } from '../config';
import { returnLinks } from '../telegram';
import { t } from '../i18n';
import { AppLogo, GitHubMark } from './Icons';
import { LangSwitch } from './LangSwitch';
import { AppearanceMenu } from './AppearanceMenu';

/** Opened in the normal browser by the Telegram Mini App, whose own browser blocks the GitHub window. */
export function TelegramSignInPage({ store, publicKey, onClose }: { store: Store; publicKey: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      setCode(await store.signInForTelegram(publicKey));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const links = code ? returnLinks(code) : null;
  return (
    <div className="login">
      <div className="login-tools">
        <LangSwitch />
        <AppearanceMenu />
      </div>
      <div className="login-card">
        <div className="login-logo">
          <AppLogo size={48} />
        </div>
        <h1>{t('Sign in for Telegram')}</h1>
        {links ? (
          <>
            <p className="muted">{t('Almost done: go back to Telegram to finish signing in.')}</p>
            <a className="btn btn-primary btn-lg login-wide" href={links.app}>
              {t('Return to Telegram')}
            </a>
            <p className="login-more small">
              <a href={links.web} rel="noreferrer">
                {t('Telegram did not open?')}
              </a>
            </p>
          </>
        ) : (
          <>
            <p className="muted">{t('You are signing in to Kanban in the Telegram bot @{bot}. Continue only if you opened this page from Telegram yourself.', { bot: config.telegramBot ?? '' })}</p>
            <button className="btn btn-github btn-lg" onClick={signIn} disabled={busy}>
              <GitHubMark size={18} />
              {busy ? t('Signing in…') : t('Sign in with GitHub')}
            </button>
            {error && <div className="alert alert-error">{error}</div>}
            <p className="login-more small muted">{t('If the GitHub window does not open, open this page in Chrome or Safari.')}</p>
          </>
        )}
        <button className="btn btn-subtle" onClick={onClose}>
          {t('Stay in the browser')}
        </button>
      </div>
    </div>
  );
}
