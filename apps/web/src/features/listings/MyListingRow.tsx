import type { ListingStatus } from '@chorvabozor/shared';
import type { ReactNode } from 'react';

import { Link } from '../../app/Link';
import { Spinner } from '../../components/Spinner';
import { StatusBadge } from '../../components/StatusBadge';
import { ArchiveIcon, MapPinIcon, RefreshIcon, TagIcon } from '../../components/icons';
import type { ListingDto } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatAge, formatDate, formatPrice } from '../../lib/format';
import { categoryEmoji } from '../../lib/labels';
import { ListingMedia, MediaPlaceholder } from '../../components/ListingMedia';

interface MyListingRowProps {
  listing: ListingDto;
  /** Non-null while a transition for this listing is in flight. */
  pendingStatus: ListingStatus | null;
  onAction: (listing: ListingDto, toStatus: ListingStatus) => void;
}

interface ActionButtonProps {
  target: ListingStatus;
  label: string;
  variant: 'primary' | 'secondary';
  icon: ReactNode;
  pendingStatus: ListingStatus | null;
  onClick: () => void;
}

function ActionButton({ target, label, variant, icon, pendingStatus, onClick }: ActionButtonProps) {
  const pending = pendingStatus !== null;
  const isCurrent = pendingStatus === target;
  return (
    <button
      type="button"
      className={cn('btn btn-sm', variant === 'primary' ? 'btn-primary' : 'btn-secondary')}
      disabled={pending}
      onClick={onClick}
    >
      {isCurrent ? <Spinner className="size-3.5" /> : icon}
      {label}
    </button>
  );
}

/** Seller dashboard row with status-specific lifecycle actions. */
export function MyListingRow({ listing, pendingStatus, onAction }: MyListingRowProps) {
  const cover = listing.media[0];
  const emoji = categoryEmoji(listing.category);
  const age = formatAge(listing.ageMonths);
  const location = listing.district ? `${listing.region}, ${listing.district}` : listing.region;
  const detailPath = `/listings/${listing.id}`;

  return (
    <article className="card p-3 sm:p-3.5" aria-busy={pendingStatus !== null || undefined}>
      <div className="flex items-start gap-3">
        <Link
          to={detailPath}
          className="relative block size-24 shrink-0 overflow-hidden rounded-2xl bg-app-surface-2 transition active:scale-[0.97] sm:size-[104px]"
          aria-label={`${listing.title} — batafsil`}
        >
          {cover !== undefined ? (
            <ListingMedia key={cover.id} media={cover} alt={listing.title} fallbackEmoji={emoji} />
          ) : (
            <MediaPlaceholder emoji={emoji} />
          )}
        </Link>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={listing.status} />
            <span className="text-[11px] font-medium text-app-hint">
              {formatDate(listing.createdAt)}
            </span>
          </div>

          <Link
            to={detailPath}
            className="mt-1.5 line-clamp-2 text-[0.95rem] font-semibold leading-snug text-app-text transition hover:text-app-link"
          >
            {listing.title}
          </Link>

          <p className="mt-1 break-words text-[0.95rem] font-extrabold leading-tight tracking-tight text-app-text">
            {formatPrice(listing.price)}
          </p>

          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-app-hint">
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPinIcon className="size-3.5 shrink-0" />
              <span className="truncate">{location}</span>
            </span>
            {age !== null && (
              <span className="inline-flex shrink-0 items-center gap-1 before:size-1 before:rounded-full before:bg-current before:opacity-50">
                {age}
              </span>
            )}
          </p>
        </div>
      </div>

      {listing.status === 'PENDING_MODERATION' && (
        <p className="mt-3 rounded-xl bg-app-warning-bg px-3 py-2.5 text-xs leading-relaxed text-app-warning-fg">
          E&apos;lon moderatsiya navbatida. Tekshirilgach, u avtomatik ravishda e&apos;lonlarga
          chiqadi.
        </p>
      )}

      {listing.status === 'REJECTED' && listing.rejectionReason !== null && (
        <div className="mt-3 rounded-xl bg-app-danger-bg px-3 py-2.5 text-xs leading-relaxed text-app-danger-fg">
          <span className="font-bold">Rad etish sababi:</span> {listing.rejectionReason}
        </div>
      )}

      {listing.status === 'ARCHIVED' && (
        <p className="mt-3 rounded-xl bg-app-neutral-bg px-3 py-2.5 text-xs leading-relaxed text-app-neutral-fg">
          Arxivlangan e&apos;lonlar ommaviy ro&apos;yxatda ko&apos;rinmaydi. Qayta yuborib,
          moderatsiyaga topshirishingiz mumkin.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {listing.status === 'ACTIVE' && (
          <ActionButton
            target="SOLD"
            label="Sotildi"
            variant="primary"
            icon={<TagIcon className="size-4" />}
            pendingStatus={pendingStatus}
            onClick={() => {
              onAction(listing, 'SOLD');
            }}
          />
        )}

        {(listing.status === 'REJECTED' || listing.status === 'ARCHIVED') && (
          <ActionButton
            target="PENDING_MODERATION"
            label="Qayta yuborish"
            variant="primary"
            icon={<RefreshIcon className="size-4" />}
            pendingStatus={pendingStatus}
            onClick={() => {
              onAction(listing, 'PENDING_MODERATION');
            }}
          />
        )}

        {listing.status !== 'ARCHIVED' && (
          <ActionButton
            target="ARCHIVED"
            label="Arxivlash"
            variant="secondary"
            icon={<ArchiveIcon className="size-4" />}
            pendingStatus={pendingStatus}
            onClick={() => {
              onAction(listing, 'ARCHIVED');
            }}
          />
        )}
      </div>
    </article>
  );
}
