import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { AlertIcon, CheckIcon, InfoIcon, XIcon } from '../components/icons';
import { cn } from '../lib/cn';
import { ToastContext, type ToastApi, type ToastTone } from './toast-context';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

function ToastToneIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') {
    return <CheckIcon className="mt-0.5 size-4 shrink-0" />;
  }
  if (tone === 'error') {
    return <AlertIcon className="mt-0.5 size-4 shrink-0" />;
  }
  return <InfoIcon className="mt-0.5 size-4 shrink-0" />;
}

/** Renders transient success/error/info notifications above all screens. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback((tone: ToastTone, message: string) => {
    const id = nextId.current + 1;
    nextId.current = id;
    setToasts((previous) => [...previous.slice(-2), { id, tone, message }]);

    const timer = setTimeout(
      () => {
        timers.current.delete(id);
        setToasts((previous) => previous.filter((toast) => toast.id !== id));
      },
      tone === 'error' ? 5000 : 3500,
    );
    timers.current.set(id, timer);
  }, []);

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      for (const timer of activeTimers.values()) {
        clearTimeout(timer);
      }
      activeTimers.clear();
    };
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => {
        push('success', message);
      },
      error: (message) => {
        push('error', message);
      },
      info: (message) => {
        push('info', message);
      },
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[80] mx-auto flex w-full max-w-md flex-col gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn('toast', `toast-${toast.tone}`)}
            role={toast.tone === 'error' ? 'alert' : 'status'}
          >
            <ToastToneIcon tone={toast.tone} />
            <p className="min-w-0 flex-1 break-words">{toast.message}</p>
            <button
              type="button"
              onClick={() => {
                dismiss(toast.id);
              }}
              className="-mr-1 -mt-0.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-70 transition hover:bg-black/5 hover:opacity-100"
              aria-label="Bildirishnomani yopish"
            >
              <XIcon className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
