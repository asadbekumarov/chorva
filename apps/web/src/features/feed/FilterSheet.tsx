import {
  ANIMAL_SEXES,
  LISTING_CATEGORIES,
  LISTING_SORT_OPTIONS,
  type AnimalSex,
  type ListingCategory,
  type ListingSort,
} from '@chorvabozor/shared';
import { useState, type FormEvent } from 'react';

import { ErrorBanner } from '../../components/ErrorBanner';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { parseDecimalInput } from '../../lib/form-schemas';
import { CATEGORY_LABELS, REGION_OPTIONS, SEX_LABELS, SORT_LABELS } from '../../lib/labels';
import { hapticSelection } from '../../lib/telegram';
import { isAnimalSex, isKnownRegion, isListingCategory, type FeedFilters } from './feed-params';

interface FilterSheetProps {
  filters: FeedFilters;
  onApply: (next: FeedFilters) => void;
  onClose: () => void;
}

/** Bottom-sheet filters for the public feed (category, sex, region, price, sort). */
export function FilterSheet({ filters, onApply, onClose }: FilterSheetProps) {
  const [category, setCategory] = useState<ListingCategory | ''>(filters.category);
  const [sex, setSex] = useState<AnimalSex | ''>(filters.sex);
  const [region, setRegion] = useState(filters.region);
  const [minPrice, setMinPrice] = useState(filters.minPrice);
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice);
  const [sort, setSort] = useState<ListingSort>(filters.sort);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => {
    setError(null);
  };

  const handleReset = () => {
    setCategory('');
    setSex('');
    setRegion('');
    setMinPrice('');
    setMaxPrice('');
    setSort('newest');
    setError(null);
    hapticSelection();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const rawMin = minPrice.trim();
    const rawMax = maxPrice.trim();
    let normalizedMin = '';
    let normalizedMax = '';

    if (rawMin !== '') {
      const parsedMin = parseDecimalInput(rawMin);
      if (parsedMin === null) {
        setError("Eng past narxni to'g'ri kiriting (masalan: 5000000)");
        return;
      }
      normalizedMin = String(parsedMin);
    }

    if (rawMax !== '') {
      const parsedMax = parseDecimalInput(rawMax);
      if (parsedMax === null) {
        setError("Eng yuqori narxni to'g'ri kiriting (masalan: 25000000)");
        return;
      }
      normalizedMax = String(parsedMax);
    }

    if (
      normalizedMin !== '' &&
      normalizedMax !== '' &&
      Number(normalizedMin) > Number(normalizedMax)
    ) {
      setError('Eng past narx eng yuqori narxdan oshmasligi kerak');
      return;
    }

    hapticSelection();
    onApply({
      ...filters,
      category,
      sex,
      region,
      minPrice: normalizedMin,
      maxPrice: normalizedMax,
      sort,
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Filtrlar"
      description="Kerakli e'lonlarni topish uchun shartlarni belgilang."
      variant="sheet"
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-[0.8125rem] font-semibold text-app-text">Saralash</legend>
          <div className="flex flex-wrap gap-2">
            {LISTING_SORT_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className="chip"
                aria-pressed={sort === option}
                onClick={() => {
                  setSort(option);
                  hapticSelection();
                }}
              >
                {SORT_LABELS[option]}
              </button>
            ))}
          </div>
        </fieldset>

        <FormField label="Kategoriya" htmlFor="filter-category">
          <select
            id="filter-category"
            className="field-input"
            value={category}
            onChange={(event) => {
              const value = event.target.value;
              setCategory(isListingCategory(value) ? value : '');
            }}
          >
            <option value="">Barcha kategoriyalar</option>
            {LISTING_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {CATEGORY_LABELS[item]}
              </option>
            ))}
          </select>
        </FormField>

        <fieldset>
          <legend className="mb-2 text-[0.8125rem] font-semibold text-app-text">Jinsi</legend>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="chip"
              aria-pressed={sex === ''}
              onClick={() => {
                setSex('');
                hapticSelection();
              }}
            >
              Barchasi
            </button>
            {ANIMAL_SEXES.map((item) => (
              <button
                key={item}
                type="button"
                className="chip"
                aria-pressed={sex === item}
                onClick={() => {
                  setSex(isAnimalSex(item) ? item : '');
                  hapticSelection();
                }}
              >
                {SEX_LABELS[item]}
              </button>
            ))}
          </div>
        </fieldset>

        <FormField label="Hudud" htmlFor="filter-region">
          <select
            id="filter-region"
            className="field-input"
            value={region}
            onChange={(event) => {
              const value = event.target.value;
              setRegion(isKnownRegion(value) ? value : '');
            }}
          >
            <option value="">Barcha hududlar</option>
            {REGION_OPTIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Eng past narx" htmlFor="filter-min-price" optionalLabel="so'm">
            <input
              id="filter-min-price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="field-input"
              placeholder="0"
              value={minPrice}
              onChange={(event) => {
                setMinPrice(event.target.value);
                clearError();
              }}
            />
          </FormField>
          <FormField label="Eng yuqori narx" htmlFor="filter-max-price" optionalLabel="so'm">
            <input
              id="filter-max-price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="field-input"
              placeholder="Cheklanmagan"
              value={maxPrice}
              onChange={(event) => {
                setMaxPrice(event.target.value);
                clearError();
              }}
            />
          </FormField>
        </div>

        {error !== null && error !== '' && <ErrorBanner message={error} />}

        <div className="flex gap-2.5 pt-1">
          <button type="button" className="btn btn-secondary flex-1" onClick={handleReset}>
            Tozalash
          </button>
          <button type="submit" className="btn btn-primary flex-[1.4]">
            Filtrlarni qo&apos;llash
          </button>
        </div>
      </form>
    </Modal>
  );
}
