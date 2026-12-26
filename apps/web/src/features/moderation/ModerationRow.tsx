import { Link } from '../../app/Link';
import { ListingMedia, MediaPlaceholder } from '../../components/ListingMedia';
import { Spinner } from '../../components/Spinner';
import { StatusBadge } from '../../components/StatusBadge';
import { CheckIcon, MapPinIcon, TagIcon, XIcon } from '../../components/icons';
import type { ListingDto } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatAge, formatDate, formatNumber, formatPrice, initials } from '../../lib/format';
import { categoryEmoji, categoryShortLabel, sexLabel } from '../../lib/labels';

interface ModerationRowProps {
  listing: ListingDto;
  /** Approval mutation is currently in flight for this listing. */
  approvePending: boolean;
  /** Any moderation mutation is in flight (disables actions). */
  busy: boolean;
  /** True when opened from a bot moderation notification deep link. */
  highlighted?: boolean | undefined;
  onApprove: (listing: ListingDto) => void;
  onReject: (listing: ListingDto) => void;
}

/** Moderation queue card with content preview and approve/reject controls. */
export function ModerationRow({
  listing,
  approvePending,
  busy,
  highlighted = false,
  onApprove,
  onReject,
}: ModerationRowProps) {
  const cover = listing.media[0];
  const emoji = categoryEmoji(listing.category);
  const age = formatAge(listing.ageMonths);
  const seller = listing.seller;
  const sellerName =
    [seller.firstName, seller.lastName ?? '']
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .join(' ') || 'Sotuvchi';
  const sellerUsername = seller.username?.trim() ?? '';
  const location = listing.district ? `${listing.region}, ${listing.district}` : listing.region;
  const detailPath = `/listings/${listing.id}`;
  const canDecide = listing.status === 'PENDING_MODERATION';

  return (
    <article
      id={`moderation-listing-${listing.id}`}
      className={cn(
        'card p-3.5 sm:p-4',
        highlighted && 'ring-2 ring-app-accent ring-offset-2 ring-offset-app-bg',
      )}
      aria-busy={approvePending || undefined}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge status={listing.status} />
        <span className="chip-mini">
          <span aria-hidden="true">{emoji}</span>
          {categoryShortLabel(listing.category)}
        </span>
        <span className="ml-auto text-[11px] font-medium text-app-hint">
          {formatDate(listing.createdAt)}
        </span>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <Link
          to={detailPath}
          className="relative block size-24 shrink-0 overflow-hidden rounded-2xl bg-app-surface-2 transition active:scale-[0.97] sm:size-28"
          aria-label={`${listing.title} — batafsil`}
        >
          {cover !== undefined ? (
            <ListingMedia key={cover.id} media={cover} alt={listing.title} fallbackEmoji={emoji} />
          ) : (
            <MediaPlaceholder emoji={emoji} />
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <Link
            to={detailPath}
            className="line-clamp-2 text-[0.95rem] font-semibold leading-snug text-app-text transition hover:text-app-link"
          >
            {listing.title}
          </Link>

          <p className="mt-1 break-words text-base font-extrabold leading-tight tracking-tight text-app-text">
            {formatPrice(listing.price)}
            {listing.negotiable && (
              <span className="ml-1.5 align-middle text-[11px] font-semibold text-app-success-fg">
                Kelishiladi
              </span>
            )}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-app-hint">
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPinIcon className="size-3.5 shrink-0" />
              <span className="truncate">{location}</span>
            </span>
            {age !== null && <span>{age}</span>}
            {listing.sex !== null && <span>{sexLabel(listing.sex)}</span>}
            <span className="inline-flex items-center gap-1">
              <TagIcon className="size-3.5 shrink-0" />
              {formatNumber(listing.headCount)} bosh
            </span>
          </div>
        </div>
      </div>

      <p className="mt-3 line-clamp-3 break-words rounded-2xl bg-app-surface-2 px-3 py-2.5 text-xs leading-relaxed text-app-hint">
        {listing.description}
      </p>

      <div className="mt-3 flex items-center gap-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-app-info-bg text-[10px] font-bold text-app-info-fg">
          {initials(seller.firstName, seller.lastName)}
        </span>
        <p className="min-w-0 flex-1 truncate text-xs font-medium text-app-text">
          {sellerName}
          {sellerUsername !== '' && (
            <span className="ml-1.5 font-normal text-app-hint">@{sellerUsername}</span>
          )}
        </p>
      </div>

      {listing.status === 'REJECTED' && listing.rejectionReason !== null && (
        <div className="mt-3 rounded-xl bg-app-danger-bg px-3 py-2.5 text-xs leading-relaxed text-app-danger-fg">
          <span className="font-bold">Rad etish sababi:</span> {listing.rejectionReason}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2 border-t border-app-border/70 pt-3">
        <Link to={detailPath} className="btn btn-secondary btn-sm">
          Batafsil
        </Link>

        {canDecide && (
          <>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={busy}
              onClick={() => {
                onReject(listing);
              }}
            >
              <XIcon className="size-4" />
              Rad etish
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={() => {
                onApprove(listing);
              }}
            >
              {approvePending ? <Spinner className="size-3.5" /> : <CheckIcon className="size-4" />}
              {approvePending ? 'Tasdiqlanmoqda...' : 'Tasdiqlash'}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
