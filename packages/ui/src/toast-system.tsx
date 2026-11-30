'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@newsim/utils';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  type?: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
}

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message: string;
  durationMs: number;
}

const TOAST_EVENT = 'newsim:toast';

const DEFAULT_TITLES: Record<ToastType, string> = {
  success: 'Success',
  error: 'Action Failed',
  warning: 'Attention Required',
  info: 'Notice',
};

export function showToast(input: ToastInput | string, typeOverride?: ToastType): void {
  if (typeof window === 'undefined') return;
  const normalized: ToastInput =
    typeof input === 'string'
      ? { message: input, type: typeOverride || 'info' }
      : { ...input, type: typeOverride || input.type || 'info' };

  const toastType: ToastType = normalized.type || 'info';
  const detail: ToastItem = {
    id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: toastType,
    title: normalized.title || DEFAULT_TITLES[toastType],
    message: normalized.message,
    durationMs:
      typeof normalized.durationMs === 'number'
        ? normalized.durationMs
        : toastType === 'error'
          ? 6000
          : 4500,
  };

  window.dispatchEvent(new CustomEvent<ToastItem>(TOAST_EVENT, { detail }));
}

export const toast = {
  success: (message: string, title?: string, durationMs?: number) =>
    showToast({ type: 'success', message, title, durationMs }),
  error: (message: string, title?: string, durationMs?: number) =>
    showToast({ type: 'error', message, title, durationMs }),
  warning: (message: string, title?: string, durationMs?: number) =>
    showToast({ type: 'warning', message, title, durationMs }),
  info: (message: string, title?: string, durationMs?: number) =>
    showToast({ type: 'info', message, title, durationMs }),
};

export function useToast() {
  return toast;
}

const TYPE_STYLES: Record<
  ToastType,
  {
    borderAccent: string;
    iconBg: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    borderAccent: 'border-l-emerald-500',
    iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  error: {
    borderAccent: 'border-l-rose-500',
    iconBg: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
    Icon: AlertCircle,
  },
  warning: {
    borderAccent: 'border-l-amber-500',
    iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    borderAccent: 'border-l-[#1F5F8B] dark:border-l-[#5FA8D3]',
    iconBg: 'bg-[#1F5F8B]/12 dark:bg-[#5FA8D3]/15 text-[#1F5F8B] dark:text-[#5FA8D3]',
    Icon: Info,
  },
};

export function ToastViewport({ maxVisible = 5 }: { maxVisible?: number }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  }, []);

  useEffect(() => {
    const handleToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastItem>).detail;
      if (!detail || !detail.message) return;

      setItems((prev) => [detail, ...prev].slice(0, maxVisible));

      if (detail.durationMs > 0) {
        timersRef.current[detail.id] = setTimeout(() => {
          dismiss(detail.id);
        }, detail.durationMs);
      }
    };

    window.addEventListener(TOAST_EVENT, handleToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, handleToast);
      Object.values(timersRef.current).forEach(clearTimeout);
    };
  }, [dismiss, maxVisible]);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none print:hidden"
    >
      {items.map((item) => {
        const style = TYPE_STYLES[item.type] || TYPE_STYLES.info;
        const Icon = style.Icon;
        return (
          <div
            key={item.id}
            role="status"
            className={cn(
              'pointer-events-auto rounded-[14px] border border-[var(--color-border)] border-l-4 bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-xl p-3.5 flex items-start gap-3 animate-in slide-in-from-right-6 fade-in duration-200',
              style.borderAccent
            )}
          >
            <span
              className={cn(
                'mt-0.5 shrink-0 w-8 h-8 rounded-[10px] flex items-center justify-center',
                style.iconBg
              )}
            >
              <Icon className="w-4 h-4" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[var(--color-heading)] font-heading leading-snug">
                {item.title}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5 leading-relaxed break-words">
                {item.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="shrink-0 p-1 rounded-[8px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-hover-bg)] cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
