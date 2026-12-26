import type { ListingStatus } from '@chorvabozor/shared';

import { cn } from '../lib/cn';
import { STATUS_LABELS } from '../lib/labels';
import { AlertIcon, ArchiveIcon, CheckCircleIcon, ClockIcon, TagIcon } from './icons';

const STATUS_STYLES: Record<ListingStatus, string> = {
  PENDING_MODERATION: 'bg-app-warning-bg text-app-warning-fg',
  ACTIVE: 'bg-app-success-bg text-app-success-fg',
  SOLD: 'bg-app-info-bg text-app-info-fg',
  ARCHIVED: 'bg-app-neutral-bg text-app-neutral-fg',
  REJECTED: 'bg-app-danger-bg text-app-danger-fg',
};

function StatusIcon({ status }: { status: ListingStatus }) {
  const className = 'size-3.5 shrink-0';
  switch (status) {
    case 'PENDING_MODERATION':
      return <ClockIcon className={className} />;
    case 'ACTIVE':
      return <CheckCircleIcon className={className} />;
    case 'SOLD':
      return <TagIcon className={className} />;
    case 'ARCHIVED':
      return <ArchiveIcon className={className} />;
    case 'REJECTED':
      return <AlertIcon className={className} />;
  }
}

export function StatusBadge({
  status,
  className,
}: {
  status: ListingStatus;
  className?: string | undefined;
}) {
  return (
    <span className={cn('badge', STATUS_STYLES[status], className)}>
      <StatusIcon status={status} />
      {STATUS_LABELS[status]}
    </span>
  );
}
