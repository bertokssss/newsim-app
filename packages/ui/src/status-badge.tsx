'use client';

import React from 'react';
import { cn } from '@newsim/utils';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'accent';

const STATUS_TONE_MAP: Record<string, StatusTone> = {
  ACTIVE: 'success',
  APPROVED: 'success',
  ENROLLED: 'success',
  PAID: 'success',
  VERIFIED: 'success',
  PASSED: 'success',
  ISSUED: 'success',
  CLAIMED: 'success',
  OPEN: 'success',
  CLEARED: 'success',
  PRESENT: 'success',
  PUBLISHED: 'success',
  ONLINE: 'info',

  COMPLETED: 'info',
  IN_PROGRESS: 'info',
  PROCESSING: 'info',
  PENDING_REVIEW: 'info',
  UNDER_REVIEW: 'info',
  ONGOING: 'info',
  SCHEDULED: 'info',
  UPCOMING: 'info',
  WALK_IN: 'accent',

  PENDING: 'warning',
  PAYMENT_PENDING: 'warning',
  QUALIFICATION_CHECK: 'warning',
  QUEUED: 'warning',
  LATE: 'warning',
  EXCUSED: 'warning',
  AWAITING_COMPLETION_CONFIRMATION: 'warning',

  REJECTED: 'danger',
  FAILED: 'danger',
  SUSPENDED: 'danger',
  LOCKED: 'danger',
  CANCELLED: 'danger',
  REVOKED: 'danger',
  WITHHELD: 'danger',
  ABSENT: 'danger',
  FLAGGED: 'danger',
  CONFIRMED_VIOLATION: 'danger',
  INVALIDATED: 'danger',
  FULL: 'danger',

  INACTIVE: 'neutral',
  DRAFT: 'neutral',
  ARCHIVED: 'neutral',
  CLOSED: 'neutral',
  NONE: 'neutral',
};

const TONE_CLASSES: Record<StatusTone, string> = {
  success:
    'bg-[#16A34A]/12 text-[#15803D] dark:text-[#4ADE80] border-[#16A34A]/30',
  warning:
    'bg-[#D97706]/12 text-[#B45309] dark:text-[#FBBF24] border-[#D97706]/30',
  danger:
    'bg-[#E11D48]/12 text-[#BE123C] dark:text-[#FB7185] border-[#E11D48]/30',
  info:
    'bg-[#1F5F8B]/12 dark:bg-[#5FA8D3]/15 text-[#1F5F8B] dark:text-[#5FA8D3] border-[#1F5F8B]/25 dark:border-[#5FA8D3]/30',
  accent:
    'bg-[#D8C4A5]/25 dark:bg-[#D8C4A5]/15 text-[#6E5631] dark:text-[#D8C4A5] border-[#D8C4A5]/50',
  neutral:
    'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/25',
};

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: string;
  label?: string;
  tone?: StatusTone;
  size?: 'sm' | 'md';
  dot?: boolean;
}

export function StatusBadge({
  status,
  label,
  tone,
  size = 'sm',
  dot = false,
  className,
  ...props
}: StatusBadgeProps) {
  const norm = String(status || 'PENDING')
    .toUpperCase()
    .trim()
    .replace(/[\s-]+/g, '_');

  const resolvedTone = tone || STATUS_TONE_MAP[norm] || 'neutral';
  const displayLabel = label || norm.replace(/_/g, ' ');

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-badge border font-semibold uppercase tracking-wide whitespace-nowrap font-space-grotesk',
        size === 'sm' ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-xs',
        TONE_CLASSES[resolvedTone],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            'w-1.5 h-1.5 rounded-full shrink-0',
            resolvedTone === 'success' && 'bg-[#16A34A]',
            resolvedTone === 'warning' && 'bg-[#D97706]',
            resolvedTone === 'danger' && 'bg-[#E11D48]',
            resolvedTone === 'info' && 'bg-[#1F5F8B] dark:bg-[#5FA8D3]',
            resolvedTone === 'accent' && 'bg-[#D8C4A5]',
            resolvedTone === 'neutral' && 'bg-slate-400'
          )}
        />
      )}
      <span>{displayLabel}</span>
    </span>
  );
}
