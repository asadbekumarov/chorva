import { Link } from '../app/Link';
import { useAuth } from '../app/auth-context';
import { ErrorBanner } from './ErrorBanner';
import { LockIcon, SendIcon } from './icons';

interface LoginRequiredProps {
  title: string;
  description: string;
}

/**
 * Shown on protected screens for visitors without a Telegram session. Inside
 * Telegram the retry button verifies initData; in a plain browser it explains
 * that the Mini App must be opened through the bot.
 */
export function LoginRequired({ title, description }: LoginRequiredProps) {
  const auth = useAuth();

  return (
    <div className="card flex flex-col items-center px-5 py-9 text-center">
      <div className="flex size-16 items-center justify-center rounded-[22px] bg-app-success-bg text-app-success-fg">
        <LockIcon className="size-8" />
      </div>
      <h2 className="mt-4 text-lg font-bold tracking-tight text-app-text">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-app-hint">{description}</p>

      {auth.error !== null && auth.error !== '' && (
        <ErrorBanner message={auth.error} className="mt-5 w-full text-left" />
      )}

      <button
        type="button"
        className="btn btn-primary mt-6 w-full max-w-xs"
        onClick={() => {
          void auth.attemptLogin();
        }}
      >
        <SendIcon className="size-4" />
        Telegram orqali kirish
      </button>
      <Link to="/" className="btn btn-ghost btn-sm mt-2">
        E&apos;lonlarni ko&apos;rish
      </Link>
      <p className="mt-4 max-w-xs text-xs leading-relaxed text-app-hint">
        Ilovani Telegram bot orqali ochsangiz, hisobingiz avtomatik tiklanadi.
      </p>
    </div>
  );
}
