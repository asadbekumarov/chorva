import { useState } from 'react';

import { Link } from '../../app/Link';
import { useAuth } from '../../app/auth-context';
import { ListingMedia, MediaPlaceholder } from '../../components/ListingMedia';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatusBadge } from '../../components/StatusBadge';
import {
  CheckIcon,
  FlagIcon,
  InfoIcon,
  LockIcon,
  MapPinIcon,
  SendIcon,
  VideoIcon,
} from '../../components/icons';
import type { ListingDto } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatAge, formatDate, formatNumber, formatPrice, initials } from '../../lib/format';
import { categoryEmoji, categoryLabel, categoryShortLabel, sexLabel } from '../../lib/labels';
import { hapticImpact } from '../../lib/telegram';
import { ReportModal } from '../reports/ReportModal';

interface ListingDetailContentProps {
  listing: ListingDto;
  onBack: () => void;
}

interface Fact {
  label: string;
  value: string;
}

/** Full listing page: gallery, facts, description, seller contact and report flow. */
export function ListingDetailContent({ listing, onBack }: ListingDetailContentProps) {
  const auth = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);

  const media = listing.media;
  const activeMedia = media[activeIndex] ?? media[0];
  const emoji = categoryEmoji(listing.category);
  const age = formatAge(listing.ageMonths);
  const district = listing.district?.trim() ?? '';
  const location = district === '' ? listing.region : `${listing.region}, ${district}`;
  const isOwner = auth.user !== null && auth.user.id === listing.sellerId;
  const canReport = !isOwner;

  const seller = listing.seller;
  const sellerName =
    [seller.firstName, seller.lastName ?? '']
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .join(' ') || 'Sotuvchi';
  const sellerUsername = seller.username?.trim() ?? '';

  const facts: Fact[] = [
    { label: 'Kategoriya', value: categoryLabel(listing.category) },
    { label: 'Jinsi', value: listing.sex !== null ? sexLabel(listing.sex) : "Ko'rsatilmagan" },
    { label: 'Yoshi', value: age ?? "Ko'rsatilmagan" },
    { label: 'Bosh soni', value: `${formatNumber(listing.headCount)} bosh` },
    { label: 'Zoti', value: listing.breed ?? "Ko'rsatilmagan" },
    {
      label: "O'rtacha vazni",
      value: listing.weightKg !== null ? `${formatNumber(listing.weightKg)} kg` : "Ko'rsatilmagan",
    },
    { label: 'Hudud', value: location },
    {
      label: listing.publishedAt !== null ? "E'lon qilingan" : 'Yaratilgan',
      value: formatDate(listing.publishedAt ?? listing.createdAt),
    },
  ];

  const handleReportClick = () => {
    hapticImpact('light');
    if (auth.isAuthenticated && auth.token !== null) {
      setReportOpen(true);
    } else {
      setLoginPromptOpen(true);
    }
  };

  const showStatus = listing.status !== 'ACTIVE' || isOwner;

  return (
    <div className="animate-fade-in">
      <PageHeader title="E'lon tafsilotlari" back={{ onClick: onBack }} />

      <div className="mx-auto w-full max-w-2xl px-4 pb-8 pt-4 sm:px-6">
        <article className="flex flex-col gap-4">
          <section aria-label="Media galereyasi">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-app-border bg-app-surface-2 shadow-sm">
              {activeMedia !== undefined ? (
                <ListingMedia
                  key={activeMedia.id}
                  media={activeMedia}
                  alt={`${listing.title} — ${activeIndex + 1}-media`}
                  controls
                  fallbackEmoji={emoji}
                  fallbackLabel="Media yuklanmadi"
                />
              ) : (
                <MediaPlaceholder emoji={emoji} label="Media yuklanmagan" />
              )}

              <span className="glass-badge pointer-events-none absolute left-3 top-3 inline-flex max-w-[65%] items-center gap-1.5 truncate rounded-full px-2.5 py-1.5 text-[11px] font-semibold leading-none">
                <span aria-hidden="true">{emoji}</span>
                {categoryShortLabel(listing.category)}
              </span>

              {media.length > 0 && (
                <span className="glass-badge pointer-events-none absolute right-3 top-3 rounded-full px-2.5 py-1.5 text-[11px] font-semibold leading-none">
                  {media.length > 1
                    ? `${activeIndex + 1} / ${media.length}`
                    : activeMedia?.type === 'VIDEO'
                      ? 'Video'
                      : 'Rasm'}
                </span>
              )}
            </div>

            {media.length > 1 && (
              <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto px-0.5 py-0.5">
                {media.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveIndex(index);
                      hapticImpact('light');
                    }}
                    aria-label={`${index + 1}-medianni ko'rsatish`}
                    aria-pressed={index === activeIndex}
                    className={cn(
                      'relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 bg-app-surface-2 transition',
                      index === activeIndex
                        ? 'border-app-accent opacity-100 shadow-sm'
                        : 'border-transparent opacity-70 hover:opacity-100',
                    )}
                  >
                    <ListingMedia
                      key={item.id}
                      media={item}
                      alt={`${listing.title} — ${index + 1}-media`}
                      controls={false}
                      fallbackEmoji={emoji}
                    />
                    {item.type === 'VIDEO' && (
                      <span className="glass-badge pointer-events-none absolute bottom-1 right-1 flex size-5 items-center justify-center rounded-full">
                        <VideoIcon className="size-3" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="break-words text-[1.75rem] font-extrabold leading-none tracking-tight text-app-link">
                  {formatPrice(listing.price)}
                </p>
                {listing.negotiable && (
                  <span className="badge mt-2 bg-app-success-bg text-app-success-fg">
                    Kelishiladi
                  </span>
                )}
              </div>
              {showStatus && <StatusBadge status={listing.status} />}
            </div>

            <h2 className="mt-3 break-words text-xl font-bold leading-snug tracking-tight text-app-text">
              {listing.title}
            </h2>
            <p className="mt-1.5 inline-flex items-start gap-1 text-xs font-medium leading-snug text-app-hint">
              <MapPinIcon className="mt-px size-4 shrink-0" />
              <span>{location}</span>
            </p>

            {isOwner && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-app-info-bg px-3 py-2.5 text-xs font-semibold text-app-info-fg">
                <span className="inline-flex items-center gap-1.5">
                  <InfoIcon className="size-4 shrink-0" />
                  Bu sizning e&apos;loningiz
                </span>
                <Link
                  to="/mine"
                  className="rounded-lg bg-app-surface/70 px-2.5 py-1.5 text-xs font-semibold text-app-text transition hover:bg-app-surface active:scale-95"
                >
                  Mening e&apos;lonlarim
                </Link>
              </div>
            )}

            {isOwner && listing.status === 'REJECTED' && listing.rejectionReason !== null && (
              <div className="mt-2.5 rounded-2xl bg-app-danger-bg px-3 py-2.5 text-xs leading-relaxed text-app-danger-fg">
                <span className="font-bold">Rad etish sababi:</span> {listing.rejectionReason}
              </div>
            )}
          </section>

          <section className="card p-4 sm:p-5">
            <h3 className="text-sm font-bold tracking-tight text-app-text">
              Asosiy ma&apos;lumotlar
            </h3>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-0 rounded-2xl bg-app-surface-2 px-3 py-2.5">
                  <dt className="text-[11px] font-medium text-app-hint">{fact.label}</dt>
                  <dd className="mt-0.5 break-words text-[13px] font-semibold leading-snug text-app-text">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card p-4 sm:p-5">
            <h3 className="text-sm font-bold tracking-tight text-app-text">Tavsif</h3>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-app-text">
              {listing.description}
            </p>
          </section>

          <section className="card p-4 sm:p-5" aria-label="Sotuvchi">
            <h3 className="text-sm font-bold tracking-tight text-app-text">Sotuvchi</h3>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-app-success-bg text-base font-bold text-app-success-fg">
                {initials(seller.firstName, seller.lastName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.95rem] font-semibold text-app-text">{sellerName}</p>
                <p className="mt-0.5 truncate text-xs text-app-hint">
                  {sellerUsername !== '' ? `@${sellerUsername}` : 'Telegram foydalanuvchisi'}
                </p>
              </div>
              {sellerUsername !== '' && (
                <a
                  href={`https://t.me/${encodeURIComponent(sellerUsername)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm shrink-0"
                  onClick={() => {
                    hapticImpact('light');
                  }}
                >
                  <SendIcon className="size-4" />
                  Aloqa
                </a>
              )}
            </div>
            {sellerUsername === '' && (
              <p className="mt-3 rounded-xl bg-app-surface-2 px-3 py-2.5 text-xs leading-relaxed text-app-hint">
                Sotuvchi Telegram username&apos;ini ko&apos;rsatmagan, shu sababli
                to&apos;g&apos;ridan-to&apos;g&apos;ri havola mavjud emas.
              </p>
            )}
          </section>

          {canReport && (
            <div className="flex flex-col items-center gap-2 pb-1 pt-1">
              {reported ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-app-success-fg">
                  <CheckIcon className="size-4" />
                  Shikoyatingiz yuborilgan. Rahmat!
                </p>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-app-hint hover:text-app-danger-fg"
                  onClick={handleReportClick}
                >
                  <FlagIcon className="size-4" />
                  E&apos;lon haqida shikoyat qilish
                </button>
              )}
            </div>
          )}
        </article>
      </div>

      {reportOpen && auth.token !== null && (
        <ReportModal
          listingId={listing.id}
          token={auth.token}
          onClose={() => {
            setReportOpen(false);
          }}
          onReported={() => {
            setReportOpen(false);
            setReported(true);
          }}
        />
      )}

      <Modal
        open={loginPromptOpen}
        onClose={() => {
          setLoginPromptOpen(false);
        }}
        title="Kirish talab qilinadi"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-app-success-bg text-app-success-fg">
            <LockIcon className="size-7" />
          </div>
          <p className="text-sm leading-relaxed text-app-hint">
            Shikoyat yuborish uchun Telegram hisobi orqali kirishingiz kerak. Ilovani Telegram bot
            orqali ochsangiz, hisobingiz avtomatik tiklanadi.
          </p>
          <div className="mt-2 flex w-full flex-col gap-2">
            <Link
              to="/mine"
              className="btn btn-primary btn-block"
              onClick={() => {
                setLoginPromptOpen(false);
              }}
            >
              Hisobga kirish
            </Link>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => {
                setLoginPromptOpen(false);
              }}
            >
              Yopish
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
