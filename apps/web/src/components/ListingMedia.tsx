import { useState } from 'react';

import { cn } from '../lib/cn';
import { AlertIcon } from './icons';

interface MediaPlaceholderProps {
  emoji: string;
  label?: string | undefined;
  className?: string | undefined;
}

/** Decorative gradient panel shown when a listing has no usable image. */
export function MediaPlaceholder({ emoji, label, className }: MediaPlaceholderProps) {
  return (
    <div
      className={cn(
        'media-placeholder flex h-full w-full flex-col items-center justify-center gap-1.5 text-center',
        className,
      )}
      role="img"
      aria-label={label ?? 'Media mavjud emas'}
    >
      <span className="text-4xl leading-none drop-shadow-sm sm:text-5xl" aria-hidden="true">
        {emoji}
      </span>
      {label !== undefined && label !== '' && (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-app-hint">
          <AlertIcon className="size-3.5" />
          {label}
        </span>
      )}
    </div>
  );
}

interface ListingMediaProps {
  media: { type: 'IMAGE' | 'VIDEO'; url: string };
  alt: string;
  className?: string | undefined;
  controls?: boolean | undefined;
  fallbackEmoji: string;
  fallbackLabel?: string | undefined;
}

/**
 * Renders an image or video media URL with a graceful fallback when the remote
 * file cannot be loaded. Mount with `key={url}` so a failed URL resets.
 */
export function ListingMedia({
  media,
  alt,
  className,
  controls = false,
  fallbackEmoji,
  fallbackLabel = 'Media yuklanmadi',
}: ListingMediaProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <MediaPlaceholder emoji={fallbackEmoji} label={fallbackLabel} />;
  }

  if (media.type === 'VIDEO') {
    return (
      <video
        src={media.url}
        className={cn('h-full w-full bg-black object-cover', className)}
        controls={controls}
        playsInline
        muted={!controls}
        preload="metadata"
        aria-label={alt}
        onError={() => {
          setFailed(true);
        }}
      >
        Brauzeringiz video elementini qo'llab-quvvatlamaydi.
      </video>
    );
  }

  return (
    <img
      src={media.url}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={cn('h-full w-full object-cover', className)}
      onError={() => {
        setFailed(true);
      }}
    />
  );
}
