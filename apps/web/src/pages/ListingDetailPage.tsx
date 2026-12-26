import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { Link } from '../app/Link';
import { useRouter } from '../app/router-context';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { PageHeader } from '../components/PageHeader';
import { DetailSkeleton } from '../components/Skeletons';
import { SearchIcon } from '../components/icons';
import { ListingDetailContent } from '../features/listings/ListingDetailContent';
import { ApiError, api, getErrorMessage } from '../lib/api';
import { useTelegramBackButton } from '../lib/use-telegram-back-button';

/** Listing detail route: fetches by id and wires browser/Telegram back controls. */
export function ListingDetailPage({ listingId }: { listingId: string }) {
  const { canGoBack, back, navigate } = useRouter();

  const handleBack = useCallback(() => {
    if (canGoBack) {
      back();
    } else {
      navigate('/');
    }
  }, [canGoBack, back, navigate]);

  useTelegramBackButton(true, handleBack);

  const {
    data: listing,
    error,
    isPending,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['listing', listingId],
    queryFn: () => api.getListing(listingId),
  });

  if (isPending) {
    return (
      <div className="animate-fade-in">
        <PageHeader title="E'lon tafsilotlari" back={{ onClick: handleBack }} />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError) {
    const notFound = error instanceof ApiError && error.status === 404;

    return (
      <div className="animate-fade-in">
        <PageHeader
          title={notFound ? "E'lon topilmadi" : "E'lon tafsilotlari"}
          back={{ onClick: handleBack }}
        />
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          {notFound ? (
            <div className="card">
              <EmptyState
                icon={<SearchIcon />}
                title="E'lon topilmadi"
                description="Bu e'lon o'chirilgan yoki mavjud emas. Boshqa e'lonlarni ko'rib chiqishingiz mumkin."
                action={
                  <Link to="/" className="btn btn-primary btn-sm">
                    E&apos;lonlarga qaytish
                  </Link>
                }
              />
            </div>
          ) : (
            <ErrorState
              title="E'lonni yuklab bo'lmadi"
              message={getErrorMessage(error)}
              onRetry={() => {
                void refetch();
              }}
              retrying={isFetching}
            />
          )}
        </div>
      </div>
    );
  }

  return <ListingDetailContent key={listing.id} listing={listing} onBack={handleBack} />;
}
