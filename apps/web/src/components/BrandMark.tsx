import { cn } from '../lib/cn';

/** ChorvaBozor brand emblem: a stylized livestock head with horns. */
export function BrandMark({ className }: { className?: string | undefined }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn('size-10 shrink-0', className)}
      role="img"
      aria-label="ChorvaBozor logotipi"
    >
      <rect width="40" height="40" rx="12" className="fill-app-accent" />
      <path
        d="M13.2 16.4c-2.3-.9-4.6-2.7-5.7-5.4 3-.3 5.8.9 7.7 3.1M26.8 16.4c2.3-.9 4.6-2.7 5.7-5.4-3-.3-5.8.9-7.7 3.1"
        className="stroke-app-accent-text"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M13.5 20.3c0-3.6 2.9-6.4 6.5-6.4s6.5 2.8 6.5 6.4c0 4.3-2.6 8.1-6.5 10.6-3.9-2.5-6.5-6.3-6.5-10.6Z"
        className="fill-app-accent-text"
      />
      <circle cx="17.4" cy="20" r="1.2" className="fill-app-accent" />
      <circle cx="22.6" cy="20" r="1.2" className="fill-app-accent" />
      <path
        d="M18.6 24c.8.7 2 .7 2.8 0"
        className="stroke-app-accent"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
