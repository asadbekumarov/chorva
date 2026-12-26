import type { ReactNode } from 'react';

import { ChevronLeftIcon } from './icons';

interface PageHeaderProps {
  title: string;
  subtitle?: string | undefined;
  back?: { onClick: () => void; label?: string | undefined } | undefined;
  right?: ReactNode;
}

/** Sticky blurred screen header with Telegram safe-area padding. */
export function PageHeader({ title, subtitle, back, right }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-app-border/70 bg-app-bg/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-2.5 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        {back !== undefined && (
          <button
            type="button"
            onClick={back.onClick}
            className="icon-btn -ml-1.5 size-10 shrink-0 border border-app-border bg-app-surface shadow-sm"
            aria-label={back.label ?? 'Orqaga'}
          >
            <ChevronLeftIcon className="size-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-tight tracking-tight text-app-text sm:text-xl">
            {title}
          </h1>
          {subtitle !== undefined && subtitle !== '' && (
            <p className="mt-0.5 truncate text-xs font-medium text-app-hint">{subtitle}</p>
          )}
        </div>
        {right !== undefined && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
      </div>
    </header>
  );
}
