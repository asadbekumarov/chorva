import { zodResolver } from '@hookform/resolvers/zod';
import { REPORT_REASONS } from '@chorvabozor/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { useToast } from '../../app/toast-context';
import { ErrorBanner } from '../../components/ErrorBanner';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { Spinner } from '../../components/Spinner';
import { ApiError, api, getErrorMessage } from '../../lib/api';
import {
  REPORT_FORM_DEFAULT_VALUES,
  reportFormSchema,
  type ReportFormOutput,
  type ReportFormValues,
} from '../../lib/form-schemas';
import { REPORT_REASON_LABELS } from '../../lib/labels';
import { hapticNotify } from '../../lib/telegram';

interface ReportModalProps {
  listingId: string;
  token: string;
  onClose: () => void;
  onReported: () => void;
}

function reportErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'CONFLICT' || error.status === 409) {
      return "Siz bu e'lon haqida allaqachon shikoyat yuborgansiz.";
    }
    if (error.status === 404) {
      return "Bu e'lon endi mavjud emas.";
    }
    if (error.status === 401) {
      return 'Sessiya muddati tugagan. Iltimos, ilovani Telegram orqali qayta oching.';
    }
  }
  return getErrorMessage(error);
}

/** Authenticated report form (RHF + shared `createReportSchema`). */
export function ReportModal({ listingId, token, onClose, onReported }: ReportModalProps) {
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReportFormValues, unknown, ReportFormOutput>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: REPORT_FORM_DEFAULT_VALUES,
    mode: 'onTouched',
  });

  const mutation = useMutation({
    mutationFn: (data: ReportFormOutput) => api.createReport(token, listingId, data),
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
      await mutation.mutateAsync(data);
      hapticNotify('success');
      toast.success("Shikoyatingiz qabul qilindi. Moderatorlar uni ko'rib chiqadi.");
      onReported();
    } catch (error) {
      hapticNotify('error');
      setFormError(reportErrorMessage(error));
    }
  });

  return (
    <Modal
      open
      onClose={handleClose}
      title="Shikoyat yuborish"
      description="E'lon qoidalarga xilof bo'lsa, moderatorlarga xabar bering."
      dismissible={!pending}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormField label="Sabab" htmlFor="report-reason" required error={errors.reason?.message}>
          <select
            id="report-reason"
            className="field-input"
            aria-invalid={errors.reason !== undefined ? true : undefined}
            aria-describedby={errors.reason !== undefined ? 'report-reason-error' : undefined}
            {...register('reason')}
          >
            <option value="" disabled>
              Sababni tanlang
            </option>
            {REPORT_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {REPORT_REASON_LABELS[reason]}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Qo'shimcha ma'lumot"
          htmlFor="report-details"
          optionalLabel="Ixtiyoriy"
          error={errors.details?.message}
          hint="Kamida 3 ta belgi. Bu ma'lumot faqat moderatorlarga ko'rinadi."
        >
          <textarea
            id="report-details"
            rows={3}
            className="field-input"
            placeholder="Muammoni qisqacha tasvirlab bering..."
            aria-invalid={errors.details !== undefined ? true : undefined}
            aria-describedby={
              errors.details !== undefined ? 'report-details-error' : 'report-details-hint'
            }
            {...register('details')}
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
          <button type="submit" className="btn btn-primary flex-1" disabled={pending}>
            {pending && <Spinner />}
            {pending ? 'Yuborilmoqda...' : 'Shikoyat yuborish'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
