'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ConfirmationModal } from './confirmation-dialog/ConfirmationModal';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
}

interface PendingConfirm extends ConfirmDialogOptions {
  resolve: (confirmed: boolean) => void;
}

const CONFIRM_EVENT = 'newsim:confirm';

/**
 * Opens an application-styled confirmation dialog instead of native browser confirm().
 */
export function confirmDialog(options: ConfirmDialogOptions | string): Promise<boolean> {
  if (typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  const normalized: ConfirmDialogOptions =
    typeof options === 'string'
      ? { title: 'Confirm Action', message: options, variant: 'warning' }
      : options;

  return new Promise<boolean>((resolve) => {
    window.dispatchEvent(
      new CustomEvent<PendingConfirm>(CONFIRM_EVENT, {
        detail: { ...normalized, resolve },
      })
    );
  });
}

export function ConfirmDialogViewport() {
  const [queue, setQueue] = useState<PendingConfirm[]>([]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<PendingConfirm>).detail;
      if (!detail) return;
      setQueue((prev) => [...prev, detail]);
    };
    window.addEventListener(CONFIRM_EVENT, handler);
    return () => window.removeEventListener(CONFIRM_EVENT, handler);
  }, []);

  const current = queue[0] || null;

  const closeCurrent = useCallback(
    (accepted: boolean) => {
      if (!current) return;
      current.resolve(accepted);
      setQueue((prev) => prev.slice(1));
    },
    [current]
  );

  if (!current) return null;

  return (
    <ConfirmationModal
      isOpen={Boolean(current)}
      onClose={() => closeCurrent(false)}
      onConfirm={() => closeCurrent(true)}
      title={current.title}
      message={current.message}
      confirmText={current.confirmText || 'Confirm'}
      cancelText={current.cancelText || 'Cancel'}
      variant={current.variant || 'danger'}
    />
  );
}
