import type { ListingStatus } from '@chorvabozor/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Link } from '../app/Link';
import { useAuth } from '../app/auth-context';
import { useRouter } from '../app/router-context';
import { useToast } from '../app/toast-context';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ErrorState } from '../components/ErrorState';
import { LoginRequired } from '../components/LoginRequired';
import { PageHeader } from '../components/PageHeader';
import { ListingRowsSkeleton } from '../components/Skeletons';
import { Spinner } from '../components/Spinner';
import { CheckCircleIcon, RefreshIcon, ShieldIcon, XIcon } from '../components/icons';
import { ModerationRow } from '../features/moderation/ModerationRow';
import { RejectModal } from '../features/moderation/RejectModal';
import { ApiError, api, getErrorMessage, type ListingDto } from '../lib/api';
import { hapticImpact, hapticNotify, hapticSelection } from '../lib/telegram';
import { useLoadMoreTrigger } from '../lib/use-load-more';
import { MODERATION_TABS, STATUS_LABELS } from '../lib/labels';

function AccessDenied() {
  return (
    <div className="card flex flex-col items-center px-5 py-9 text-center">
      <div className="flex size-16 items-center justify-center rounded-[22px] bg-app-danger-bg text-app-danger-fg">
        <ShieldIcon className="size-8" />
      </div>
      <h2 className="mt-4 text-lg font-bold tracking-tight text-app-text">Ruxsat yo&apos;q</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-app-hint">
        Moderatsiya bo&apos;limi faqat moderator va administratorlar uchun ochiq.
      </p>
      <Link to="/" className="btn btn-primary btn-sm mt-5">
        E&apos;lonlarga qaytish
      </Link>
    </div>
  );
}

interface EmptyQueueProps {
  status: ListingStatus;
  onRefresh: () => void;
}

function EmptyQueue({ status, onRefresh }: EmptyQueueProps) {
  const copy =
    status === 'PENDING_MODERATION'
      ? {
          icon: <CheckCircleIcon />,
          title: "Tekshirilmagan e'lonlar yo'q",
          description:
            "Barcha kelgan e'lonlar ko'rib chiqilgan. Yangi e'lon kelganda shu ro'yxatda paydo bo'ladi.",
        }
      : status === 'REJECTED'
        ? {
            icon: <XIcon />,
            title: "Rad etilgan e'lonlar yo'q",
            description: "Hozircha moderatorlar tomonidan rad etilgan e'lonlar mavjud emas.",
          }
        : {
            icon: <ShieldIcon />,
            title: "Faol e'lonlar yo'q",
            description: "Tasdiqlangan va hozirda ommaviy ro'yxatda turgan e'lonlar yo'q.",
          };

  return (
    <div className="card">
      <EmptyState
        icon={copy.icon}
        title={copy.title}
        description={copy.description}
        action={
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
            <RefreshIcon className="size-4" />
            Yangilash
          </button>
        }
      />
    </div>
  );
}

/** Staff-only moderation queue (rendered only for MODERATOR / ADMIN sessions). */
export function ModerationPage() {
  const auth = useAuth();
  const { searchParams } = useRouter();
  const token = auth.isAuthenticated ? auth.token : null;
  const highlightId = searchParams.get('listing') ?? searchParams.get('moderation');

  return (
    <div className="animate-fade-in">
      <PageHeader title="Moderatsiya" subtitle="E'lonlarni tekshiring va tasdiqlang" />
      <div className="mx-auto w-full max-w-2xl px-4 py-4 sm:px-6 sm:py-5">
        {token === null ? (
          <LoginRequired
            title="Moderatsiya uchun kiring"
            description="E'lonlarni ko'rib chiqish va qaror qabul qilish uchun Telegram hisobingiz orqali kiring."
          />
        ) : !auth.isStaff ? (
          <AccessDenied />
        ) : (
          <ModerationContent token={token} highlightId={highlightId} />
        )}
      </div>
    </div>
  );
}

interface ModerationContentProps {
  token: string;
  /** Listing opened from a bot notification deep link. */
  highlightId: string | null;
}

function ModerationContent({ token, highlightId }: ModerationContentProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ListingStatus>('PENDING_MODERATION');
  const [rejectTarget, setRejectTarget] = useState<ListingDto | null>(null);
  const scrolledForRef = useRef<string | null>(null);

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
    queryKey: ['moderation', 'listings', status],
    queryFn: ({ pageParam }) =>
      api.listModerationListings(token, {
        status,
        limit: 20,
        ...(pageParam === undefined ? {} : { cursor: pageParam }),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const listings = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);

  // Scroll the deep-linked listing into view once it is present in the queue.
  useEffect(() => {
    if (highlightId === null || highlightId === '') {
      return;
    }
    if (status !== 'PENDING_MODERATION' || scrolledForRef.current === highlightId) {
      return;
    }
    if (!listings.some((listing) => listing.id === highlightId)) {
      return;
    }
    const node = document.getElementById(`moderation-listing-${highlightId}`);
    if (node !== null) {
      scrolledForRef.current = highlightId;
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightId, listings, status]);

  const loadMoreRef = useLoadMoreTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    enabled: !isPending && !isFetchNextPageError && listings.length > 0,
    resetKey: status,
  });

  const approveMutation = useMutation({
    mutationFn: (listing: ListingDto) =>
      api.decideModeration(token, listing.id, { decision: 'APPROVE' }),
    onSuccess: (updated) => {
      hapticNotify('success');
      toast.success("E'lon tasdiqlandi va e'lonlarga chiqdi");
      queryClient.setQueryData(['listing', updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['moderation'] });
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
    },
    onError: (mutationError, listing) => {
      hapticNotify('error');
      toast.error(getErrorMessage(mutationError));
      void queryClient.invalidateQueries({ queryKey: ['listing', listing.id] });
      if (
        mutationError instanceof ApiError &&
        (mutationError.code === 'INVALID_TRANSITION' ||
          mutationError.code === 'CONFLICT' ||
          mutationError.status === 404)
      ) {
        void queryClient.invalidateQueries({ queryKey: ['moderation'] });
        void queryClient.invalidateQueries({ queryKey: ['listings'] });
      }
    },
  });

  const approvingId =
    approveMutation.isPending && approveMutation.variables !== undefined
      ? approveMutation.variables.id
      : null;
  const approveBusy = approveMutation.isPending;

  const changeStatus = (next: ListingStatus) => {
    if (next === status) {
      return;
    }
    hapticSelection();
    setStatus(next);
  };

  const handleApprove = (listing: ListingDto) => {
    if (approveBusy || rejectTarget !== null) {
      return;
    }
    hapticImpact('light');
    approveMutation.mutate(listing);
  };

  const handleReject = (listing: ListingDto) => {
    if (approveBusy || rejectTarget !== null) {
      return;
    }
    hapticImpact('light');
    setRejectTarget(listing);
  };

  const activeTabLabel =
    MODERATION_TABS.find((tab) => tab.status === status)?.label ?? STATUS_LABELS[status];
  const summaryText = isPending
    ? 'Navbat yuklanmoqda...'
    : `${activeTabLabel}: ${listings.length}${hasNextPage ? '+' : ''} ta e'lon`;

  return (
    <>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Moderatsiya holati bo'yicha filtr"
      >
        {MODERATION_TABS.map((tab) => (
          <button
            key={tab.status}
            type="button"
            className="chip"
            aria-pressed={status === tab.status}
            onClick={() => {
              changeStatus(tab.status);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <p className="mb-3 mt-3 text-xs font-medium text-app-hint" aria-live="polite">
        {summaryText}
      </p>

      {isPending ? (
        <ListingRowsSkeleton count={4} />
      ) : isError && listings.length === 0 ? (
        <ErrorState
          title="Moderatsiya navbatini yuklab bo'lmadi"
          message={getErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
          retrying={isFetching}
        />
      ) : listings.length === 0 ? (
        <EmptyQueue
          status={status}
          onRefresh={() => {
            void refetch();
          }}
        />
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
              <ModerationRow
                key={listing.id}
                listing={listing}
                approvePending={approvingId === listing.id}
                busy={approveBusy || rejectTarget !== null}
                highlighted={highlightId === listing.id}
                onApprove={handleApprove}
                onReject={handleReject}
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

      {rejectTarget !== null && (
        <RejectModal
          listing={rejectTarget}
          token={token}
          onClose={() => {
            setRejectTarget(null);
          }}
        />
      )}
    </>
  );
}
