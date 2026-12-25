import { useEffect, useState } from 'react';
import type { Store } from '../store';
import { t } from '../i18n';
import { hasLoginCode, needsBrowserSignIn, openBrowserSignIn } from '../telegram';
import { AppLogo, GitHubMark, Icon } from './Icons';
import { LangSwitch } from './LangSwitch';
import { AppearanceMenu } from './AppearanceMenu';

export function LoginPage({ store }: { store: Store }) {
  // Opened from Telegram with a finished sign-in: the store is completing it.
  const [busy, setBusy] = useState(hasLoginCode);
  const [inBrowser, setInBrowser] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const demo = store.mode === 'local';

  // Errors of a sign-in that went through another page arrive after this one has loaded.
  useEffect(() => {
    let alive = true;
    store.consumeAuthError().then((e) => {
      if (!alive || !e) return;
      setBusy(false);
      setError(e);
    });
    return () => {
      alive = false;
    };
  }, [store]);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!demo && needsBrowserSignIn()) {
        await openBrowserSignIn();
        setInBrowser(true);
      } else await store.signIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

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
        <h1>Kanban</h1>
        <p className="muted">{t('Jira-style boards: epics, versions, priorities, Markdown descriptions, checklists, comments and team permissions.')}</p>
        <button className="btn btn-github btn-lg" onClick={signIn} disabled={busy}>
          {demo ? <Icon name="user" size={18} /> : <GitHubMark size={18} />}
          {busy ? t('Signing in…') : demo ? t('Enter demo mode') : t('Sign in with GitHub')}
        </button>
        {error && <div className="alert alert-error">{error}</div>}
        {inBrowser && !error && <div className="alert alert-info login-note">{t('The sign-in page has opened in your browser. Sign in there and return to Telegram with the button on that page.')}</div>}
        <ul className="login-features">
          <li>🎮 {t('Game dev template: features, bugs, art, audio, levels, milestones')}</li>
          <li>🏠 {t('Home template: chores, shopping, repairs, finances, health')}</li>
          <li>🍿 {t('Movies, series and games: covers, release dates, ratings')}</li>
          <li>👥 {t('Members by GitHub username and 5 access levels')}</li>
        </ul>
      </div>
    </div>
  );
}
