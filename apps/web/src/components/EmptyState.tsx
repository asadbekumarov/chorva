import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string | undefined;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <div className="flex size-16 items-center justify-center rounded-[22px] bg-app-surface-2 text-app-hint [&>svg]:size-7">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-bold text-app-text">{title}</h3>
      {description !== undefined && description !== '' && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-app-hint">{description}</p>
      )}
      {action !== undefined && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>
      )}
    </div>
  );
}
