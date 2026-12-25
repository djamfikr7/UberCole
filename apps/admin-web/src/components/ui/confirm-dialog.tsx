'use client';

import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Modal } from './overlay';
import { Button } from './button';

/**
 * Delete / destructive-action confirmation — 1785334944.png (Delete Confirm).
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Delete',
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title?: string;
  description?: string;
  confirmLabel?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title} className="max-w-sm">
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger/5 text-danger dark:bg-danger/30 dark:text-danger">
          <AlertTriangle size={20} />
        </div>
        <p className="text-sm text-muted-foreground dark:text-muted-foreground">
          {description ?? 'This action cannot be undone.'}
        </p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" size="sm" onClick={handleConfirm} disabled={busy}>
          {busy && <Loader2 size={14} className="animate-spin" />}
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
