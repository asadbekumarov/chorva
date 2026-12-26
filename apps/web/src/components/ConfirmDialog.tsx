import type { ReactNode } from 'react';

import { Modal } from './Modal';
import { Spinner } from './Spinner';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string | undefined;
  tone?: 'primary' | 'danger' | undefined;
  pending?: boolean | undefined;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmation dialog used before irreversible or visibility-changing actions. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Bekor qilish',
  tone = 'primary',
  pending = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const handleClose = () => {
    if (!pending) {
      onClose();
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title={title} dismissible={!pending}>
      <div className="flex flex-col gap-5">
        <div className="text-sm leading-relaxed text-app-hint">{message}</div>
        <div className="flex gap-2.5">
          <button
            type="button"
            className="btn btn-secondary flex-1"
            onClick={handleClose}
            disabled={pending}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === 'danger' ? 'btn btn-danger flex-1' : 'btn btn-primary flex-1'}
            onClick={onConfirm}
            disabled={pending}
          >
            {pending && <Spinner />}
            {pending ? 'Bajarilmoqda...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
