import type { ReactNode } from 'react';

import { cn } from '../lib/cn';
import { AlertIcon } from './icons';

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: string | undefined;
  hint?: string | undefined;
  required?: boolean | undefined;
  optionalLabel?: string | undefined;
  className?: string | undefined;
  children: ReactNode;
}

/** Label + control + inline validation message with Uzbek-first styling. */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required = false,
  optionalLabel,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[0.8125rem] font-semibold text-app-text">
          {label}
          {required && (
            <span className="ml-0.5 text-app-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {optionalLabel !== undefined && optionalLabel !== '' && (
          <span className="shrink-0 text-[11px] font-medium text-app-hint">{optionalLabel}</span>
        )}
      </div>

      {children}

      {error !== undefined && error !== '' ? (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="mt-1.5 flex items-start gap-1 text-xs font-medium leading-snug text-app-danger"
        >
          <AlertIcon className="mt-px size-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint !== undefined && hint !== '' ? (
        <p id={`${htmlFor}-hint`} className="mt-1.5 text-xs leading-snug text-app-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
