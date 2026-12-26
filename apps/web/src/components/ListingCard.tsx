import { Link } from '../app/Link';
import type { ListingDto } from '../lib/api';
import { cn } from '../lib/cn';
import { formatAge, formatPrice } from '../lib/format';
import { categoryEmoji, categoryShortLabel } from '../lib/labels';
import { MapPinIcon, VideoIcon } from './icons';
import { ListingMedia, MediaPlaceholder } from './ListingMedia';

interface ListingCardProps {
  listing: ListingDto;
  className?: string | undefined;
}

/** Compact marketplace card used in the public feed grid. */
export function ListingCard({ listing, className }: ListingCardProps) {
  const cover = listing.media[0];
  const age = formatAge(listing.ageMonths);
  const emoji = categoryEmoji(listing.category);
  const location = listing.district ? `${listing.region}, ${listing.district}` : listing.region;

  return (
    <Link
      to={`/listings/${listing.id}`}
      className={cn(
        'card group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.985]',
        className,
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-app-surface-2">
        {cover !== undefined ? (
          <ListingMedia key={cover.id} media={cover} alt={listing.title} fallbackEmoji={emoji} />
        ) : (
          <MediaPlaceholder emoji={emoji} />
        )}

        <span className="glass-badge absolute left-2 top-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1 truncate rounded-full px-2 py-1 text-[10px] font-semibold leading-none">
          {categoryShortLabel(listing.category)}
        </span>

        {cover?.type === 'VIDEO' && (
          <span className="glass-badge absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold leading-none">
            <VideoIcon className="size-3" />
            Video
          </span>
        )}

        {listing.media.length > 1 && (
          <span className="glass-badge absolute bottom-2 left-2 rounded-full px-2 py-1 text-[10px] font-semibold leading-none">
            {listing.media.length} ta media
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 text-[0.9375rem] font-semibold leading-snug text-app-text">
          {listing.title}
        </h3>
        <p className="mt-1.5 break-words text-base font-extrabold leading-tight tracking-tight text-app-link">
          {formatPrice(listing.price)}
        </p>
        {listing.negotiable && (
          <p className="mt-0.5 text-[11px] font-medium text-app-success-fg">Kelishiladi</p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2.5 text-[11px] font-medium text-app-hint">
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPinIcon className="size-3.5 shrink-0" />
            <span className="truncate">{location}</span>
          </span>
          {age !== null && (
            <span className="inline-flex shrink-0 items-center gap-1 before:size-1 before:rounded-full before:bg-current before:opacity-50">
              {age}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
