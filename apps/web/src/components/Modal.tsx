import { useEffect, useId, useRef, type ReactNode } from 'react';

import { cn } from '../lib/cn';
import { XIcon } from './icons';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string | undefined;
  children: ReactNode;
  /** `sheet` slides up on phones and centers on wider screens. */
  variant?: 'center' | 'sheet' | undefined;
  dismissible?: boolean | undefined;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Accessible dialog with scroll lock, Escape/backdrop dismissal and a simple
 * focus trap. Keeps mobile safe areas in mind.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  variant = 'center',
  dismissible = true,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  onCloseRef.current = onClose;
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      panelRef.current?.focus({ preventScroll: true });
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (dismissibleRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const panel = panelRef.current;
      if (panel === null) {
        return;
      }

      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => !element.hasAttribute('disabled') && element.tabIndex !== -1,
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (first === undefined || last === undefined) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === panel || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
        return;
      }

      if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const sheet = variant === 'sheet';
  const handleBackdropClick = () => {
    if (dismissibleRef.current) {
      onCloseRef.current();
    }
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex justify-center',
        sheet ? 'items-end sm:items-center sm:p-4' : 'items-center p-4',
      )}
    >
      <div
        className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={handleBackdropClick}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={
          description !== undefined && description !== '' ? descriptionId : undefined
        }
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden border border-app-border bg-app-surface text-app-text shadow-2xl outline-none',
          sheet
            ? 'max-w-lg animate-sheet-up rounded-t-[28px] sm:animate-dialog-in sm:rounded-[28px]'
            : 'max-w-md animate-dialog-in rounded-[28px]',
        )}
      >
        {sheet && (
          <div
            className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-app-border sm:hidden"
            aria-hidden="true"
          />
        )}

        <div className={cn('flex items-start gap-3 px-5 pb-2', sheet ? 'pt-6 sm:pt-5' : 'pt-5')}>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-bold leading-snug tracking-tight">
              {title}
            </h2>
            {description !== undefined && description !== '' && (
              <p id={descriptionId} className="mt-1 text-sm leading-relaxed text-app-hint">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              className="icon-btn -mr-2 -mt-1.5 size-9"
              aria-label="Yopish"
            >
              <XIcon className="size-5" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:pb-5">
          {children}
        </div>
      </div>
    </div>
  );
}
