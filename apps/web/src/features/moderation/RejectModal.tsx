import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { useToast } from '../../app/toast-context';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { Spinner } from '../../components/Spinner';
import { ApiError, api, getErrorMessage, type ListingDto } from '../../lib/api';
import { formatPrice } from '../../lib/format';
import {
  REJECT_MODERATION_DEFAULT_VALUES,
  rejectModerationFormSchema,
  type RejectModerationFormOutput,
  type RejectModerationFormValues,
} from '../../lib/form-schemas';
import { hapticNotify } from '../../lib/telegram';

interface RejectModalProps {
  listing: ListingDto;
  token: string;
  onClose: () => void;
}

/** Moderation rejection dialog: reason form backed by `moderationDecisionSchema`. */
export function RejectModal({ listing, token, onClose }: RejectModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RejectModerationFormValues, unknown, RejectModerationFormOutput>({
    resolver: zodResolver(rejectModerationFormSchema),
    defaultValues: REJECT_MODERATION_DEFAULT_VALUES,
    mode: 'onTouched',
  });

  const mutation = useMutation({
    mutationFn: (data: RejectModerationFormOutput) => api.decideModeration(token, listing.id, data),
  });

  const pending = mutation.isPending;

  const handleClose = () => {
    if (!pending) {
      onClose();
    }
  };

  const onSubmit = handleSubmit(async (data) => {
    setFormError(null);
    try {
      const updated = await mutation.mutateAsync(data);
      hapticNotify('success');
      toast.success("E'lon rad etildi. Sabab sotuvchiga ko'rsatiladi.");
      queryClient.setQueryData(['listing', updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['listings'] });
      void queryClient.invalidateQueries({ queryKey: ['moderation'] });
      onClose();
    } catch (error) {
      hapticNotify('error');
      setFormError(getErrorMessage(error));
      if (
        error instanceof ApiError &&
        (error.code === 'INVALID_TRANSITION' || error.code === 'CONFLICT' || error.status === 404)
      ) {
        void queryClient.invalidateQueries({ queryKey: ['moderation'] });
        void queryClient.invalidateQueries({ queryKey: ['listings'] });
        void queryClient.invalidateQueries({ queryKey: ['listing', listing.id] });
      }
    }
  });

  return (
    <Modal
      open
      onClose={handleClose}
      title="E'lonni rad etish"
      description="Rad etish sababi sotuvchiga ko'rsatiladi."
      dismissible={!pending}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="rounded-2xl bg-app-surface-2 px-3.5 py-2.5">
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-app-text">
            {listing.title}
          </p>
          <p className="mt-0.5 text-xs text-app-hint">
            {formatPrice(listing.price)} · {listing.seller.firstName}
          </p>
        </div>

        <FormField
          label="Rad etish sababi"
          htmlFor="rejection-reason"
          required
          error={errors.rejectionReason?.message}
          hint="Kamida 3, ko'pi bilan 500 belgi."
        >
          <textarea
            id="rejection-reason"
            rows={4}
            className="field-input"
            placeholder="Masalan: Rasmlar e'longa mos emas yoki narx noto'g'ri ko'rsatilgan."
            aria-invalid={errors.rejectionReason !== undefined ? true : undefined}
            aria-describedby={
              errors.rejectionReason !== undefined
                ? 'rejection-reason-error'
                : 'rejection-reason-hint'
            }
            {...register('rejectionReason')}
          />
        </FormField>

        {formError !== null && formError !== '' && <ErrorBanner message={formError} />}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            className="btn btn-secondary flex-1"
            onClick={handleClose}
            disabled={pending}
          >
            Bekor qilish
          </button>
          <button type="submit" className="btn btn-danger flex-1" disabled={pending}>
            {pending && <Spinner />}
            {pending ? 'Rad etilmoqda...' : 'Rad etish'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
