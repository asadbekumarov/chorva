import { AlertIcon, RefreshIcon } from './icons';
import { Spinner } from './Spinner';

interface ErrorStateProps {
  title?: string | undefined;
  message: string;
  onRetry?: (() => void) | undefined;
  retrying?: boolean | undefined;
}

export function ErrorState({
  title = 'Xatolik yuz berdi',
  message,
  onRetry,
  retrying = false,
}: ErrorStateProps) {
  return (
    <div className="card flex flex-col items-center px-5 py-9 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-app-danger-bg text-app-danger-fg">
        <AlertIcon className="size-7" />
      </div>
      <h3 className="mt-4 text-base font-bold text-app-text">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-app-hint">{message}</p>
      {onRetry !== undefined && (
        <button
          type="button"
          className="btn btn-secondary mt-5"
          onClick={onRetry}
          disabled={retrying}
        >
          {retrying ? <Spinner /> : <RefreshIcon className="size-4" />}
          Qayta urinish
        </button>
      )}
    </div>
  );
}
