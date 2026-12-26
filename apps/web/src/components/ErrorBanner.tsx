import { cn } from '../lib/cn';
import { AlertIcon, RefreshIcon } from './icons';
import { Spinner } from './Spinner';

interface ErrorBannerProps {
  message: string;
  onRetry?: (() => void) | undefined;
  retrying?: boolean | undefined;
  className?: string | undefined;
}

export function ErrorBanner({ message, onRetry, retrying = false, className }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2.5 rounded-2xl border border-app-danger-fg/20 bg-app-danger-bg px-3.5 py-3 text-sm font-medium text-app-danger-fg',
        className,
      )}
    >
      <AlertIcon className="mt-0.5 size-4 shrink-0" />
      <p className="min-w-0 flex-1 break-words leading-relaxed">{message}</p>
      {onRetry !== undefined && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-semibold underline decoration-2 underline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {retrying ? <Spinner className="size-3.5" /> : <RefreshIcon className="size-3.5" />}
          Qayta urinish
        </button>
      )}
    </div>
  );
}
