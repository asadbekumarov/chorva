import { zodResolver } from '@hookform/resolvers/zod';
import {
  ANIMAL_SEXES,
  LISTING_CATEGORIES,
  LISTING_MEDIA_TYPES,
  MAX_LISTING_MEDIA_ITEMS,
  type ListingMediaType,
} from '@chorvabozor/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';

import { useRouter } from '../../app/router-context';
import { useToast } from '../../app/toast-context';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FormField } from '../../components/FormField';
import { Spinner } from '../../components/Spinner';
import { ImageIcon, SendIcon, TrashIcon, VideoIcon } from '../../components/icons';
import { api, getErrorMessage } from '../../lib/api';
import {
  CREATE_LISTING_DEFAULT_VALUES,
  createListingFormSchema,
  type CreateListingFormOutput,
  type CreateListingFormValues,
} from '../../lib/form-schemas';
import { CATEGORY_LABELS, REGION_OPTIONS, SEX_LABELS } from '../../lib/labels';
import { hapticNotify, hapticSelection } from '../../lib/telegram';

const MEDIA_TYPE_LABELS: Record<ListingMediaType, string> = {
  IMAGE: 'Rasm',
  VIDEO: 'Video',
};

interface FormSectionProps {
  title: string;
  description?: string | undefined;
  children: ReactNode;
}

function FormSection({ title, description, children }: FormSectionProps) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-4">
        <h2 className="text-base font-bold tracking-tight text-app-text">{title}</h2>
        {description !== undefined && description !== '' && (
          <p className="mt-1 text-xs leading-relaxed text-app-hint">{description}</p>
        )}
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** Seller listing form with Uzbek validation and media URL rows. */
export function CreateListingForm({ token }: { token: string }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateListingFormValues, unknown, CreateListingFormOutput>({
    resolver: zodResolver(createListingFormSchema),
    defaultValues: CREATE_LISTING_DEFAULT_VALUES,
    mode: 'onTouched',
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'media',
  });

  const mutation = useMutation({
    mutationFn: (data: CreateListingFormOutput) => api.createListing(token, data),
  });

  const pending = mutation.isPending || isSubmitting;

  const addMedia = (type: ListingMediaType) => {
    if (fields.length >= MAX_LISTING_MEDIA_ITEMS) {
      return;
    }
    hapticSelection();
    append({ type, url: '' });
  };

  const removeMedia = (index: number) => {
    hapticSelection();
    remove(index);
  };

  const onSubmit = handleSubmit(async (data) => {
    setFormError(null);
    try {
      const created = await mutation.mutateAsync(data);
      hapticNotify('success');
      toast.success("E'loningiz moderatsiyaga yuborildi");
      queryClient.setQueryData(['listing', created.id], created);
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['moderation'] });
      router.navigate('/mine', { replace: true });
    } catch (error) {
      hapticNotify('error');
      setFormError(getErrorMessage(error));
    }
  });

  const mediaArrayError = errors.media?.message;
  const mediaLimitReached = fields.length >= MAX_LISTING_MEDIA_ITEMS;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormSection
        title="Asosiy ma'lumotlar"
        description="Xaridorlar chorvangizni tez topishi uchun aniq va to'liq ma'lumot bering."
      >
        <FormField label="Sarlavha" htmlFor="title" required error={errors.title?.message}>
          <input
            id="title"
            type="text"
            autoComplete="off"
            className="field-input"
            placeholder="Masalan: Sog'lom Simental sigirlari"
            aria-invalid={errors.title !== undefined ? true : undefined}
            aria-describedby={errors.title !== undefined ? 'title-error' : undefined}
            {...register('title')}
          />
        </FormField>

        <FormField
          label="Tavsif"
          htmlFor="description"
          required
          error={errors.description?.message}
          hint="Chorvaning holati, emlanishi va boshqa muhim ma'lumotlarni yozing (10–5000 belgi)."
        >
          <textarea
            id="description"
            rows={5}
            className="field-input"
            placeholder="Chorva haqida batafsil ma'lumot bering..."
            aria-invalid={errors.description !== undefined ? true : undefined}
            aria-describedby={
              errors.description !== undefined ? 'description-error' : 'description-hint'
            }
            {...register('description')}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Kategoriya"
            htmlFor="category"
            required
            error={errors.category?.message}
          >
            <select
              id="category"
              className="field-input"
              aria-invalid={errors.category !== undefined ? true : undefined}
              aria-describedby={errors.category !== undefined ? 'category-error' : undefined}
              {...register('category')}
            >
              <option value="" disabled>
                Kategoriyani tanlang
              </option>
              {LISTING_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Zoti"
            htmlFor="breed"
            optionalLabel="Ixtiyoriy"
            error={errors.breed?.message}
          >
            <input
              id="breed"
              type="text"
              autoComplete="off"
              className="field-input"
              placeholder="Masalan: Simental"
              aria-invalid={errors.breed !== undefined ? true : undefined}
              aria-describedby={errors.breed !== undefined ? 'breed-error' : undefined}
              {...register('breed')}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Jinsi"
            htmlFor="sex"
            optionalLabel="Ixtiyoriy"
            error={errors.sex?.message}
          >
            <select
              id="sex"
              className="field-input"
              aria-invalid={errors.sex !== undefined ? true : undefined}
              aria-describedby={errors.sex !== undefined ? 'sex-error' : undefined}
              {...register('sex')}
            >
              <option value="">Ko&apos;rsatilmagan</option>
              {ANIMAL_SEXES.map((sex) => (
                <option key={sex} value={sex}>
                  {SEX_LABELS[sex]}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Yoshi (oyda)"
            htmlFor="ageMonths"
            optionalLabel="Ixtiyoriy"
            error={errors.ageMonths?.message}
            hint="Masalan: 24 (12 oy = 1 yil)"
          >
            <input
              id="ageMonths"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="field-input"
              placeholder="24"
              aria-invalid={errors.ageMonths !== undefined ? true : undefined}
              aria-describedby={
                errors.ageMonths !== undefined ? 'ageMonths-error' : 'ageMonths-hint'
              }
              {...register('ageMonths')}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Bosh soni"
            htmlFor="headCount"
            required
            error={errors.headCount?.message}
          >
            <input
              id="headCount"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              className="field-input"
              placeholder="1"
              aria-invalid={errors.headCount !== undefined ? true : undefined}
              aria-describedby={errors.headCount !== undefined ? 'headCount-error' : undefined}
              {...register('headCount')}
            />
          </FormField>

          <FormField
            label="O'rtacha vazni (kg)"
            htmlFor="weightKg"
            optionalLabel="Ixtiyoriy"
            error={errors.weightKg?.message}
          >
            <input
              id="weightKg"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="field-input"
              placeholder="Masalan: 320"
              aria-invalid={errors.weightKg !== undefined ? true : undefined}
              aria-describedby={errors.weightKg !== undefined ? 'weightKg-error' : undefined}
              {...register('weightKg')}
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection title="Narx va joylashuv">
        <FormField
          label="Narxi (so'm)"
          htmlFor="price"
          required
          error={errors.price?.message}
          hint="Faqat raqam kiriting. Masalan: 15000000"
        >
          <input
            id="price"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className="field-input"
            placeholder="15000000"
            aria-invalid={errors.price !== undefined ? true : undefined}
            aria-describedby={errors.price !== undefined ? 'price-error' : 'price-hint'}
            {...register('price')}
          />
        </FormField>

        <label
          htmlFor="negotiable"
          className="flex cursor-pointer items-start gap-3 rounded-2xl border border-app-border bg-app-surface-2 p-3.5 transition hover:border-app-accent/40"
        >
          <input
            id="negotiable"
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--app-accent)]"
            {...register('negotiable')}
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-app-text">Kelishiladi</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-app-hint">
              Xaridor bilan narx bo&apos;yicha kelishish mumkin
            </span>
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Hudud" htmlFor="region" required error={errors.region?.message}>
            <select
              id="region"
              className="field-input"
              aria-invalid={errors.region !== undefined ? true : undefined}
              aria-describedby={errors.region !== undefined ? 'region-error' : undefined}
              {...register('region')}
            >
              <option value="" disabled>
                Hududni tanlang
              </option>
              {REGION_OPTIONS.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Tuman / shahar"
            htmlFor="district"
            optionalLabel="Ixtiyoriy"
            error={errors.district?.message}
          >
            <input
              id="district"
              type="text"
              autoComplete="off"
              className="field-input"
              placeholder="Masalan: Zangiota"
              aria-invalid={errors.district !== undefined ? true : undefined}
              aria-describedby={errors.district !== undefined ? 'district-error' : undefined}
              {...register('district')}
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection
        title="Media"
        description="Rasm yoki video HTTPS havolasi orqali qo'shiladi. Ko'pi bilan 10 ta media."
      >
        {fields.length === 0 && (
          <p className="rounded-2xl border border-dashed border-app-border bg-app-surface-2/70 px-3.5 py-3 text-xs leading-relaxed text-app-hint">
            Hozircha media qo&apos;shmaganmisiz. Rasm yoki video qo&apos;shsangiz, e&apos;loningiz
            xaridorlar e&apos;tiborini tezroq tortadi.
          </p>
        )}

        {fields.map((field, index) => {
          const itemErrors = errors.media?.[index];
          return (
            <div
              key={field.id}
              className="rounded-2xl border border-app-border bg-app-surface-2/60 p-3"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-app-hint">{index + 1}-media</p>
                <button
                  type="button"
                  onClick={() => {
                    removeMedia(index);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-app-danger transition hover:bg-app-danger-bg"
                  aria-label={`${index + 1}-medianni o'chirish`}
                >
                  <TrashIcon className="size-3.5" />
                  O&apos;chirish
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                <FormField
                  label="Turi"
                  htmlFor={`media-${index}-type`}
                  error={itemErrors?.type?.message}
                >
                  <select
                    id={`media-${index}-type`}
                    className="field-input"
                    aria-invalid={itemErrors?.type !== undefined ? true : undefined}
                    aria-describedby={
                      itemErrors?.type !== undefined ? `media-${index}-type-error` : undefined
                    }
                    {...register(`media.${index}.type`)}
                  >
                    {LISTING_MEDIA_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {MEDIA_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField
                  label="Havola"
                  htmlFor={`media-${index}-url`}
                  error={itemErrors?.url?.message}
                >
                  <input
                    id={`media-${index}-url`}
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    className="field-input"
                    placeholder="https://..."
                    aria-invalid={itemErrors?.url !== undefined ? true : undefined}
                    aria-describedby={
                      itemErrors?.url !== undefined ? `media-${index}-url-error` : undefined
                    }
                    {...register(`media.${index}.url`)}
                  />
                </FormField>
              </div>
            </div>
          );
        })}

        {mediaArrayError !== undefined && mediaArrayError !== '' && (
          <ErrorBanner message={mediaArrayError} />
        )}

        {mediaLimitReached ? (
          <p className="text-xs font-medium text-app-hint">
            Media limitiga yetdingiz ({MAX_LISTING_MEDIA_ITEMS} ta).
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                addMedia('IMAGE');
              }}
            >
              <ImageIcon className="size-4" />
              Rasm qo&apos;shish
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                addMedia('VIDEO');
              }}
            >
              <VideoIcon className="size-4" />
              Video qo&apos;shish
            </button>
          </div>
        )}
      </FormSection>

      {formError !== null && formError !== '' && <ErrorBanner message={formError} />}

      <div className="flex flex-col gap-2.5 pt-1">
        <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={pending}>
          {pending ? <Spinner /> : <SendIcon className="size-5" />}
          {pending ? 'Yuborilmoqda...' : 'Moderatsiyaga yuborish'}
        </button>
        <p className="text-center text-xs leading-relaxed text-app-hint">
          E&apos;lon yuborilgach moderatsiya navbatiga tushadi. Tasdiqlangandan so&apos;ng u barcha
          foydalanuvchilarga ko&apos;rinadi.
        </p>
        <button
          type="button"
          className="btn btn-ghost btn-block"
          disabled={pending}
          onClick={() => {
            router.navigate('/');
          }}
        >
          Bekor qilish
        </button>
      </div>
    </form>
  );
}
