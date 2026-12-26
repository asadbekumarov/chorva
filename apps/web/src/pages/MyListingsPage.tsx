import { LISTING_STATUSES, type ListingStatus } from '@chorvabozor/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { Link } from '../app/Link';
import { useAuth } from '../app/auth-context';
import { useRouter } from '../app/router-context';
import { useToast } from '../app/toast-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ErrorState } from '../components/ErrorState';
import { LoginRequired } from '../components/LoginRequired';
import { PageHeader } from '../components/PageHeader';
import { ListingRowsSkeleton } from '../components/Skeletons';
import { Spinner } from '../components/Spinner';
import { PlusIcon, RefreshIcon } from '../components/icons';
import { MyListingRow } from '../features/listings/MyListingRow';
import { ApiError, api, getErrorMessage, type ListingDto } from '../lib/api';
import { hapticImpact, hapticNotify, hapticSelection } from '../lib/telegram';
import { useLoadMoreTrigger } from '../lib/use-load-more';
import { MY_LISTING_STATUS_TABS, STATUS_LABELS } from '../lib/labels';

function isListingStatus(value: string | null): value is ListingStatus {
  return value !== null && (LISTING_STATUSES as readonly string[]).includes(value);
}

function transitionSuccessMessage(status: ListingStatus): string {
  switch (status) {
    case 'PENDING_MODERATION':
      return "E'lon qayta moderatsiyaga yuborildi";
    case 'ACTIVE':
      return "E'lon tasdiqlandi va e'lonlarga chiqdi";
    case 'SOLD':
      return "E'lon sotilgan deb belgilandi";
    case 'ARCHIVED':
      return "E'lon arxivlandi";
    case 'REJECTED':
      return "E'lon rad etildi";
  }
}

/** Protected seller dashboard: status tabs, confirmations and lifecycle actions. */
export function MyListingsPage() {
  const auth = useAuth();
  const token = auth.isAuthenticated ? auth.token : null;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Mening e'lonlarim"
        subtitle="E'lonlaringiz holatini boshqaring"
        right={
          token !== null ? (
            <Link to="/create" className="btn btn-primary btn-sm" aria-label="Yangi e'lon qo'shish">
              <PlusIcon className="size-4" />
              <span className="hidden min-[420px]:inline">Yangi e&apos;lon</span>
            </Link>
          ) : undefined
        }
      />
      <div className="mx-auto w-full max-w-2xl px-4 py-4 sm:px-6 sm:py-5">
        {token !== null ? (
          <MyListingsContent token={token} />
        ) : (
          <LoginRequired
            title="E'lonlaringizni ko'rish uchun kiring"
            description="O'z e'lonlaringiz holatini ko'rish va ularni boshqarish uchun Telegram hisobingiz orqali kiring."
          />
        )}
      </div>
    </div>
  );
}

interface ConfirmState {
  listing: ListingDto;
  target: 'SOLD' | 'ARCHIVED';
}

function MyListingsContent({ token }: { token: string }) {
  const { searchParams, navigate } = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const rawStatus = searchParams.get('status');
  const activeStatus: ListingStatus | '' = isListingStatus(rawStatus) ? rawStatus : '';
  const statusKey = activeStatus === '' ? 'ALL' : activeStatus;

  const {
    data,
    error,
    isPending,
    isError,
    isFetching,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useInfiniteQuery({
    queryKey: ['listings', 'mine', statusKey],
    queryFn: ({ pageParam }) =>
      api.listMyListings(token, {
        limit: 20,
        ...(activeStatus === '' ? {} : { status: activeStatus }),
        ...(pageParam === undefined ? {} : { cursor: pageParam }),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const listings = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);

  const loadMoreRef = useLoadMoreTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    enabled: !isPending && !isFetchNextPageError && listings.length > 0,
    resetKey: statusKey,
  });

  const transitionMutation = useMutation({
    mutationFn: ({ listingId, toStatus }: { listingId: string; toStatus: ListingStatus }) =>
      api.transitionListing(token, listingId, { toStatus }),
    onSuccess: (updated) => {
      hapticNotify('success');
      setConfirm(null);
      toast.success(transitionSuccessMessage(updated.status));
      queryClient.setQueryData(['listing', updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (mutationError, variables) => {
      hapticNotify('error');
      setConfirm(null);
      toast.error(getErrorMessage(mutationError));
      void queryClient.invalidateQueries({ queryKey: ['listing', variables.listingId] });
      if (
        mutationError instanceof ApiError &&
        (mutationError.code === 'INVALID_TRANSITION' ||
          mutationError.code === 'CONFLICT' ||
          mutationError.status === 404)
      ) {
        void queryClient.invalidateQueries({ queryKey: ['listings'] });
        void queryClient.invalidateQueries({ queryKey: ['moderation'] });
      }
    },
  });

  const changeStatus = (next: ListingStatus | '') => {
    if (next === activeStatus) {
      return;
    }
    hapticSelection();
    const path = next === '' ? '/mine' : `/mine?status=${encodeURIComponent(next)}`;
    navigate(path, { replace: true });
  };

  const handleAction = (listing: ListingDto, toStatus: ListingStatus) => {
    if (transitionMutation.isPending) {
      return;
    }
    if (toStatus === 'SOLD' || toStatus === 'ARCHIVED') {
      hapticImpact('light');
      setConfirm({ listing, target: toStatus });
      return;
    }
    hapticImpact('light');
    transitionMutation.mutate({ listingId: listing.id, toStatus });
  };

  const pendingListingId = transitionMutation.isPending
    ? transitionMutation.variables?.listingId
    : undefined;
  const pendingStatus =
    transitionMutation.isPending && pendingListingId !== undefined
      ? (transitionMutation.variables?.toStatus ?? null)
      : null;

  const handleConfirm = () => {
    if (confirm === null || transitionMutation.isPending) {
      return;
    }
    transitionMutation.mutate({ listingId: confirm.listing.id, toStatus: confirm.target });
  };

  const summaryText = isPending
    ? "E'lonlar yuklanmoqda..."
    : `${activeStatus === '' ? "Barcha e'lonlar" : STATUS_LABELS[activeStatus]}: ${listings.length}${hasNextPage ? '+' : ''} ta`;

  return (
    <>
      <div
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0"
        role="group"
        aria-label="E'lon holati bo'yicha filtr"
      >
        {MY_LISTING_STATUS_TABS.map((tab) => {
          const value: ListingStatus | '' = tab.status ?? '';
          const active = activeStatus === value;
          return (
            <button
              key={value === '' ? 'ALL' : value}
              type="button"
              className="chip"
              aria-pressed={active}
              onClick={() => {
                changeStatus(value);
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <p className="mb-3 mt-3 text-xs font-medium text-app-hint" aria-live="polite">
        {summaryText}
      </p>

      {isPending ? (
        <ListingRowsSkeleton count={4} />
      ) : isError && listings.length === 0 ? (
        <ErrorState
          title="E'lonlaringizni yuklab bo'lmadi"
          message={getErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
          retrying={isFetching}
        />
      ) : listings.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<PlusIcon />}
            title={
              activeStatus === ''
                ? "Hali e'loningiz yo'q"
                : `${STATUS_LABELS[activeStatus]} holatida e'lon yo'q`
            }
            description={
              activeStatus === ''
                ? "Birinchi e'loningizni qo'shing. U moderatsiyadan o'tgach, xaridorlarga ko'rinadi."
                : "Boshqa holatdagi e'lonlarni ko'rish uchun filtrlarni o'zgartirib ko'ring."
            }
            action={
              <>
                {activeStatus !== '' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      changeStatus('');
                    }}
                  >
                    Barchasini ko&apos;rish
                  </button>
                )}
                <Link to="/create" className="btn btn-primary btn-sm">
                  <PlusIcon className="size-4" />
                  E&apos;lon qo&apos;shish
                </Link>
              </>
            }
          />
        </div>
      ) : (
        <>
          {error !== null && (
            <ErrorBanner
              className="mb-3"
              message={getErrorMessage(error)}
              onRetry={() => {
                if (isFetchNextPageError) {
                  void fetchNextPage();
                } else {
                  void refetch();
                }
              }}
              retrying={isFetchingNextPage || isFetching}
            />
          )}

          <div className="flex flex-col gap-3">
            {listings.map((listing) => (
              <MyListingRow
                key={listing.id}
                listing={listing}
                pendingStatus={pendingListingId === listing.id ? pendingStatus : null}
                onAction={handleAction}
              />
            ))}
          </div>

          <div ref={loadMoreRef} className="mt-6 flex flex-col items-center gap-2">
            {hasNextPage ? (
              <button
                type="button"
                className="btn btn-secondary min-w-44"
                disabled={isFetchingNextPage}
                onClick={() => {
                  void fetchNextPage();
                }}
              >
                {isFetchingNextPage ? (
                  <>
                    <Spinner />
                    Yuklanmoqda...
                  </>
                ) : (
                  <>
                    <RefreshIcon className="size-4" />
                    Yana yuklash
                  </>
                )}
              </button>
            ) : (
              <p className="py-2 text-xs font-medium text-app-hint">
                Barcha e&apos;lonlar ko&apos;rsatildi
              </p>
            )}
          </div>
        </>
      )}

      {confirm !== null && (
        <ConfirmDialog
          open
          title={
            confirm.target === 'SOLD'
              ? "E'lonni sotilgan deb belgilaysizmi?"
              : "E'lonni arxivlaysizmi?"
          }
          message={
            confirm.target === 'SOLD' ? (
              <>
                <span className="font-semibold text-app-text">«{confirm.listing.title}»</span>{' '}
                e&apos;loni sotilgan deb belgilanadi va ommaviy ro&apos;yxatdan olib tashlanadi.
              </>
            ) : (
              <>
                <span className="font-semibold text-app-text">«{confirm.listing.title}»</span>{' '}
                e&apos;loni arxivlanadi va ommaviy ro&apos;yxatda ko&apos;rinmaydi. Keyinchalik uni
                qayta moderatsiyaga yuborishingiz mumkin.
              </>
            )
          }
          confirmLabel={confirm.target === 'SOLD' ? 'Ha, sotildi' : 'Arxivlash'}
          tone={confirm.target === 'ARCHIVED' ? 'danger' : 'primary'}
          pending={transitionMutation.isPending}
          onConfirm={handleConfirm}
          onClose={() => {
            if (!transitionMutation.isPending) {
              setConfirm(null);
            }
          }}
        />
      )}
    </>
  );
}
