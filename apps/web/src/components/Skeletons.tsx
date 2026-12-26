const PLACEHOLDER_HEIGHTS = ['h-5 w-3/4', 'h-4 w-2/5', 'h-3 w-1/2'] as const;

export function ListingCardSkeleton() {
  return (
    <div className="card overflow-hidden">
      <div className="skeleton aspect-[4/3] rounded-none" />
      <div className="flex flex-col gap-2 p-3">
        <div className="skeleton h-4 w-11/12" />
        <div className="skeleton h-4 w-2/3" />
        <div className="skeleton mt-1 h-5 w-1/2" />
        <div className="skeleton h-3 w-3/4" />
      </div>
    </div>
  );
}

export function ListingGridSkeleton({ count = 6 }: { count?: number | undefined }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <ListingCardSkeleton key={index} />
      ))}
    </div>
  );
}

export function ListingRowSkeleton() {
  return (
    <div className="card flex items-start gap-3 p-3">
      <div className="skeleton size-[88px] shrink-0 rounded-2xl" />
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <div className="skeleton h-4 w-11/12" />
        <div className="skeleton h-4 w-2/3" />
        {PLACEHOLDER_HEIGHTS.map((heightClass) => (
          <div key={heightClass} className={`skeleton ${heightClass}`} />
        ))}
      </div>
    </div>
  );
}

export function ListingRowsSkeleton({ count = 4 }: { count?: number | undefined }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: count }, (_, index) => (
        <ListingRowSkeleton key={index} />
      ))}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 sm:px-6" aria-hidden="true">
      <div className="skeleton aspect-[4/3] w-full rounded-3xl" />
      <div className="flex gap-2">
        <div className="skeleton h-6 w-24 rounded-full" />
        <div className="skeleton h-6 w-20 rounded-full" />
      </div>
      <div className="skeleton h-7 w-11/12" />
      <div className="skeleton h-8 w-1/2" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="skeleton h-[66px] rounded-2xl" />
        ))}
      </div>
      <div className="skeleton h-24 w-full rounded-2xl" />
      <div className="skeleton h-20 w-full rounded-2xl" />
    </div>
  );
}
