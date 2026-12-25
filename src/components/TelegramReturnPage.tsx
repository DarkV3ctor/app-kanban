import type { GitHubReturn } from '../telegram';
import { t } from '../i18n';
import { AppLogo } from './Icons';

/** Shown in the normal browser after GitHub, when the sign-in was started in the Telegram Mini App. */
export function TelegramReturnPage({ result }: { result: GitHubReturn }) {
  return (
    <div className="login">
      <div className="login-card">
        <div className="login-logo">
          <AppLogo size={48} />
        </div>
        <h1>Kanban</h1>
        <p className="muted">{result.ok ? t('Almost done: go back to Telegram to finish signing in.') : t('GitHub did not confirm the sign-in. Go back to Telegram and try again.')}</p>
        <a className="btn btn-primary btn-lg login-wide" href={result.app}>
          {t('Return to Telegram')}
        </a>
        <p className="login-more small">
          <a href={result.web} rel="noreferrer">
            {t('Telegram did not open?')}
          </a>
        </p>
      </div>
    </div>
  );
}
