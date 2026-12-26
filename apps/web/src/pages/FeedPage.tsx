import { LISTING_CATEGORIES } from '@chorvabozor/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import { Link } from '../app/Link';
import { useAuth } from '../app/auth-context';
import { useRouter } from '../app/router-context';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ErrorState } from '../components/ErrorState';
import { ListingCard } from '../components/ListingCard';
import { BrandMark } from '../components/BrandMark';
import { ListingGridSkeleton } from '../components/Skeletons';
import { Spinner } from '../components/Spinner';
import {
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  UserIcon,
  XIcon,
} from '../components/icons';
import {
  DEFAULT_FEED_FILTERS,
  buildFeedSearch,
  countFeedFacets,
  feedFiltersToQuery,
  hasFeedFacetsOrSort,
  hasFeedRefinements,
  parseFeedFilters,
  type FeedFilters,
} from '../features/feed/feed-params';
import { FilterSheet } from '../features/feed/FilterSheet';
import { api, getErrorMessage } from '../lib/api';
import { formatCompactPrice, initials } from '../lib/format';
import { CATEGORY_EMOJI, CATEGORY_SHORT_LABELS, SEX_LABELS, SORT_LABELS } from '../lib/labels';
import { hapticSelection } from '../lib/telegram';
import { useLoadMoreTrigger } from '../lib/use-load-more';

function priceRangeLabel(minPrice: string, maxPrice: string): string {
  const min = minPrice === '' ? null : formatCompactPrice(Number(minPrice));
  const max = maxPrice === '' ? null : formatCompactPrice(Number(maxPrice));
  if (min !== null && max !== null) {
    return `${min} – ${max} so'm`;
  }
  if (min !== null) {
    return `${min} so'mdan`;
  }
  return `${max ?? ''} so'mgacha`;
}

/** Public feed: search, category chips, filter sheet and cursor pagination. */
export function FeedPage() {
  const { searchParams, navigate } = useRouter();
  const auth = useAuth();

  const filters = useMemo(() => parseFeedFilters(searchParams), [searchParams]);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const commitFilters = useCallback(
    (next: FeedFilters) => {
      filtersRef.current = next;
      navigate(`/${buildFeedSearch(next)}`, { replace: true });
    },
    [navigate],
  );

  const [filterOpen, setFilterOpen] = useState(false);
  const [searchText, setSearchText] = useState(filters.q);
  const lastCommittedQRef = useRef(filters.q);
  const skipNextDebounceRef = useRef(false);

  // Keep the search field in sync when q changes outside typing (clear, history).
  useEffect(() => {
    if (filters.q !== lastCommittedQRef.current) {
      lastCommittedQRef.current = filters.q;
      skipNextDebounceRef.current = true;
      setSearchText(filters.q);
    }
  }, [filters.q]);

  // Debounced search -> URL query.
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    const trimmed = searchText.trim();
    if (trimmed === filters.q) {
      return;
    }
    const timer = window.setTimeout(() => {
      lastCommittedQRef.current = trimmed;
      commitFilters({ ...filtersRef.current, q: trimmed });
    }, 350);
    return () => {
      window.clearTimeout(timer);
    };
  }, [searchText, filters.q, commitFilters]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchText.trim();
    setSearchText(trimmed);
    lastCommittedQRef.current = trimmed;
    commitFilters({ ...filtersRef.current, q: trimmed });
  };

  const clearSearch = () => {
    hapticSelection();
    setSearchText('');
    lastCommittedQRef.current = '';
    if (filtersRef.current.q !== '') {
      commitFilters({ ...filtersRef.current, q: '' });
    }
  };

  const clearFacetsAndSort = () => {
    hapticSelection();
    commitFilters({
      ...filtersRef.current,
      category: '',
      sex: '',
      region: '',
      minPrice: '',
      maxPrice: '',
      sort: 'newest',
    });
  };

  const clearEverything = () => {
    hapticSelection();
    setSearchText('');
    lastCommittedQRef.current = '';
    commitFilters({ ...DEFAULT_FEED_FILTERS });
  };

  const removeFilter = (patch: Partial<FeedFilters>) => {
    hapticSelection();
    commitFilters({ ...filtersRef.current, ...patch });
  };

  const applySheetFilters = (next: FeedFilters) => {
    setFilterOpen(false);
    commitFilters(next);
  };

  const toggleCategory = (category: FeedFilters['category']) => {
    hapticSelection();
    commitFilters({
      ...filtersRef.current,
      category: filtersRef.current.category === category ? '' : category,
    });
  };

  const query = useMemo(() => feedFiltersToQuery(filters), [filters]);
  const resetKey = JSON.stringify(query);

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
    queryKey: ['listings', 'feed', query],
    queryFn: ({ pageParam }) =>
      api.listListings({
        ...query,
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
    resetKey,
  });

  const facetCount = countFeedFacets(filters);
  const refined = hasFeedRefinements(filters);
  const canResetFacets = hasFeedFacetsOrSort(filters);
  const priceLabel =
    filters.minPrice !== '' || filters.maxPrice !== ''
      ? priceRangeLabel(filters.minPrice, filters.maxPrice)
      : '';

  const user = auth.user;

  return (
    <div className="animate-fade-in">
      <header className="sticky top-0 z-30 border-b border-app-border/70 bg-app-bg/85 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-4xl px-4 pb-3 pt-[max(0.85rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              className="flex min-w-0 items-center gap-2.5"
              aria-label="ChorvaBozor bosh sahifasi"
            >
              <BrandMark className="size-10 shrink-0 drop-shadow-sm" />
              <span className="min-w-0">
                <span className="block truncate text-[1.05rem] font-extrabold leading-tight tracking-tight text-app-text">
                  ChorvaBozor
                </span>
                <span className="block truncate text-[11px] font-medium text-app-hint">
                  Chorva va parranda bozori
                </span>
              </span>
            </Link>

            {user !== null ? (
              <Link
                to="/mine"
                className="flex shrink-0 items-center gap-2 rounded-full border border-app-border bg-app-surface py-1 pl-1 pr-2.5 shadow-sm transition hover:bg-app-surface-2 active:scale-95"
                aria-label="Mening e'lonlarim"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-app-success-bg text-xs font-bold text-app-success-fg">
                  {initials(user.firstName, user.lastName)}
                </span>
                <span className="hidden max-w-28 truncate text-xs font-semibold text-app-text min-[380px]:block">
                  {user.firstName}
                </span>
              </Link>
            ) : (
              <span
                className="chip-mini shrink-0 px-2.5 py-1.5 text-xs"
                title="Mehmon sifatida ko'rilmoqda"
              >
                <UserIcon className="size-3.5" />
                Mehmon
              </span>
            )}
          </div>

          <form role="search" className="relative mt-3.5" onSubmit={submitSearch}>
            <SearchIcon
              className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-app-hint"
              aria-hidden="true"
            />
            <input
              id="feed-search"
              type="search"
              className="field-input h-12 rounded-2xl bg-app-surface pl-10 pr-11 shadow-sm [&::-webkit-search-cancel-button]:appearance-none"
              placeholder="Nom, zot yoki hudud bo'yicha qidirish"
              aria-label="E'lonlarni qidirish"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={100}
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
              }}
            />
            {searchText !== '' && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-app-hint transition hover:bg-app-surface-2 hover:text-app-text"
                aria-label="Qidiruvni tozalash"
              >
                <XIcon className="size-4" />
              </button>
            )}
          </form>
        </div>
      </header>

      <div className="mx-auto w-full max-w-4xl px-4 pb-6 pt-4 sm:px-6">
        <div
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
          role="group"
          aria-label="Kategoriyalar"
        >
          <button
            type="button"
            className="chip"
            aria-pressed={filters.category === ''}
            onClick={() => {
              toggleCategory('');
            }}
          >
            Barchasi
          </button>
          {LISTING_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className="chip"
              aria-pressed={filters.category === category}
              onClick={() => {
                toggleCategory(category);
              }}
            >
              <span aria-hidden="true">{CATEGORY_EMOJI[category]}</span>
              {CATEGORY_SHORT_LABELS[category]}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm bg-app-surface"
            onClick={() => {
              setFilterOpen(true);
              hapticSelection();
            }}
            aria-haspopup="dialog"
          >
            <SlidersIcon className="size-4" />
            Filtrlar
            {facetCount > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-app-accent px-1.5 py-0.5 text-[10px] font-bold leading-none text-app-accent-text">
                {facetCount}
              </span>
            )}
          </button>

          {filters.category !== '' && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                removeFilter({ category: '' });
              }}
              aria-label={`${CATEGORY_SHORT_LABELS[filters.category]} filtrini olib tashlash`}
            >
              {CATEGORY_EMOJI[filters.category]} {CATEGORY_SHORT_LABELS[filters.category]}
              <XIcon className="size-3.5 text-app-hint" />
            </button>
          )}

          {filters.sex !== '' && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                removeFilter({ sex: '' });
              }}
              aria-label={`${SEX_LABELS[filters.sex]} filtrini olib tashlash`}
            >
              {SEX_LABELS[filters.sex]}
              <XIcon className="size-3.5 text-app-hint" />
            </button>
          )}

          {filters.region !== '' && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                removeFilter({ region: '' });
              }}
              aria-label={`${filters.region} filtrini olib tashlash`}
            >
              {filters.region}
              <XIcon className="size-3.5 text-app-hint" />
            </button>
          )}

          {priceLabel !== '' && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                removeFilter({ minPrice: '', maxPrice: '' });
              }}
              aria-label="Narx filtrini olib tashlash"
            >
              {priceLabel}
              <XIcon className="size-3.5 text-app-hint" />
            </button>
          )}

          {filters.sort !== 'newest' && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                removeFilter({ sort: 'newest' });
              }}
              aria-label="Saralash filtrini olib tashlash"
            >
              {SORT_LABELS[filters.sort]}
              <XIcon className="size-3.5 text-app-hint" />
            </button>
          )}

          {canResetFacets && (
            <button
              type="button"
              className="px-1 py-1 text-xs font-semibold text-app-link underline-offset-2 hover:underline"
              onClick={clearFacetsAndSort}
            >
              Hammasini tozalash
            </button>
          )}
        </div>

        <div className="mb-3 mt-4 flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-app-hint" aria-live="polite">
            {isPending
              ? "E'lonlar yuklanmoqda..."
              : listings.length > 0
                ? `${listings.length} ta e'lon`
                : filters.q !== ''
                  ? `"${filters.q}" bo'yicha natijalar`
                  : "E'lonlar"}
          </p>
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-app-border bg-app-surface px-3 py-1.5 text-xs font-semibold text-app-text shadow-sm transition hover:bg-app-surface-2 active:scale-95"
            onClick={() => {
              setFilterOpen(true);
              hapticSelection();
            }}
            aria-label={`Saralash: ${SORT_LABELS[filters.sort]}. O'zgartirish`}
          >
            <SlidersIcon className="size-3.5 text-app-hint" />
            {SORT_LABELS[filters.sort]}
          </button>
        </div>

        {isPending ? (
          <ListingGridSkeleton count={6} />
        ) : isError && listings.length === 0 ? (
          <ErrorState
            title="E'lonlarni yuklab bo'lmadi"
            message={getErrorMessage(error)}
            onRetry={() => {
              void refetch();
            }}
            retrying={isFetching}
          />
        ) : listings.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={refined ? <SearchIcon /> : <SparklesIcon />}
              title={refined ? 'Hech narsa topilmadi' : "Hozircha e'lonlar yo'q"}
              description={
                refined
                  ? "Tanlangan shartlarga mos e'lon topilmadi. Qidiruv so'zini o'zgartirib yoki filtrlarni tozalab ko'ring."
                  : "Birinchi bo'lib chorvangizni e'lon qiling — e'loningiz moderatsiyadan o'tgach shu yerda paydo bo'ladi."
              }
              action={
                refined ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={clearEverything}
                  >
                    <RefreshIcon className="size-4" />
                    Filtrlarni tozalash
                  </button>
                ) : (
                  <Link to="/create" className="btn btn-primary btn-sm">
                    <PlusIcon className="size-4" />
                    E&apos;lon qo&apos;shish
                  </Link>
                )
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

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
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
      </div>

      {filterOpen && (
        <FilterSheet
          filters={filters}
          onApply={applySheetFilters}
          onClose={() => {
            setFilterOpen(false);
          }}
        />
      )}
    </div>
  );
}
