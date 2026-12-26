import {
  ANIMAL_SEXES,
  LISTING_CATEGORIES,
  LISTING_SORT_OPTIONS,
  MAX_LISTING_PRICE,
  type AnimalSex,
  type ListingCategory,
  type ListingSort,
} from '@chorvabozor/shared';

import type { ListingQuery } from '../../lib/api';
import { parseDecimalInput } from '../../lib/form-schemas';
import { REGION_OPTIONS } from '../../lib/labels';

export interface FeedFilters {
  q: string;
  category: ListingCategory | '';
  sex: AnimalSex | '';
  region: string;
  minPrice: string;
  maxPrice: string;
  sort: ListingSort;
}

export const DEFAULT_FEED_FILTERS: FeedFilters = {
  q: '',
  category: '',
  sex: '',
  region: '',
  minPrice: '',
  maxPrice: '',
  sort: 'newest',
};

export function isListingCategory(value: string): value is ListingCategory {
  return (LISTING_CATEGORIES as readonly string[]).includes(value);
}

export function isAnimalSex(value: string): value is AnimalSex {
  return (ANIMAL_SEXES as readonly string[]).includes(value);
}

export function isListingSort(value: string): value is ListingSort {
  return (LISTING_SORT_OPTIONS as readonly string[]).includes(value);
}

export function isKnownRegion(value: string): boolean {
  return (REGION_OPTIONS as readonly string[]).includes(value);
}

/** Normalizes a non-negative price string, or returns `''` when invalid/blank. */
export function normalizePriceInput(raw: string): string {
  const parsed = parseDecimalInput(raw);
  if (parsed === null || parsed < 0 || parsed > MAX_LISTING_PRICE) {
    return '';
  }
  return String(parsed);
}

export function parseFeedFilters(searchParams: URLSearchParams): FeedFilters {
  const rawQ = searchParams.get('q') ?? '';
  const rawCategory = searchParams.get('category') ?? '';
  const rawSex = searchParams.get('sex') ?? '';
  const rawRegion = (searchParams.get('region') ?? '').trim();
  const rawSort = searchParams.get('sort') ?? 'newest';

  const minPrice = normalizePriceInput(searchParams.get('minPrice') ?? '');
  let maxPrice = normalizePriceInput(searchParams.get('maxPrice') ?? '');
  if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) {
    maxPrice = '';
  }

  return {
    q: rawQ.trim().slice(0, 100),
    category: isListingCategory(rawCategory) ? rawCategory : '',
    sex: isAnimalSex(rawSex) ? rawSex : '',
    region: isKnownRegion(rawRegion) ? rawRegion : '',
    minPrice,
    maxPrice,
    sort: isListingSort(rawSort) ? rawSort : 'newest',
  };
}

/** Serializes filters to a `/?...` location, omitting defaults for clean URLs. */
export function buildFeedSearch(filters: FeedFilters): string {
  const params = new URLSearchParams();
  const q = filters.q.trim();
  const minPrice = normalizePriceInput(filters.minPrice);
  let maxPrice = normalizePriceInput(filters.maxPrice);

  if (q !== '') {
    params.set('q', q);
  }
  if (filters.category !== '') {
    params.set('category', filters.category);
  }
  if (filters.sex !== '') {
    params.set('sex', filters.sex);
  }
  if (filters.region !== '') {
    params.set('region', filters.region);
  }
  if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) {
    maxPrice = '';
  }
  if (minPrice !== '') {
    params.set('minPrice', minPrice);
  }
  if (maxPrice !== '') {
    params.set('maxPrice', maxPrice);
  }
  if (filters.sort !== 'newest') {
    params.set('sort', filters.sort);
  }

  const query = params.toString();
  return query === '' ? '' : `?${query}`;
}

/** Builds the API query for the public feed (always defaults to `limit: 20`). */
export function feedFiltersToQuery(filters: FeedFilters): ListingQuery {
  const q = filters.q.trim();
  const minPrice = normalizePriceInput(filters.minPrice);
  let maxPrice = normalizePriceInput(filters.maxPrice);
  if (minPrice !== '' && maxPrice !== '' && Number(minPrice) > Number(maxPrice)) {
    maxPrice = '';
  }

  return {
    limit: 20,
    sort: filters.sort,
    ...(q === '' ? {} : { q }),
    ...(filters.category === '' ? {} : { category: filters.category }),
    ...(filters.sex === '' ? {} : { sex: filters.sex }),
    ...(filters.region === '' ? {} : { region: filters.region }),
    ...(minPrice === '' ? {} : { minPrice: Number(minPrice) }),
    ...(maxPrice === '' ? {} : { maxPrice: Number(maxPrice) }),
  };
}

export function countFeedFacets(filters: FeedFilters): number {
  return [filters.category, filters.sex, filters.region, filters.minPrice, filters.maxPrice].filter(
    (value) => value !== '',
  ).length;
}

export function hasFeedRefinements(filters: FeedFilters): boolean {
  return filters.q.trim() !== '' || countFeedFacets(filters) > 0 || filters.sort !== 'newest';
}

export function hasFeedFacetsOrSort(filters: FeedFilters): boolean {
  return countFeedFacets(filters) > 0 || filters.sort !== 'newest';
}
