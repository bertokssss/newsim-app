'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '@newsim/utils';

export const DEFAULT_PAGE_SIZES = [10, 25, 50, 100] as const;

export interface PaginationControlsProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  itemLabel?: string;
  className?: string;
  compact?: boolean;
}

export function paginateItems<T>(items: T[], page: number, pageSize: number): {
  items: T[];
  totalItems: number;
  totalPages: number;
  page: number;
} {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    totalItems,
    totalPages,
    page: safePage,
  };
}

export function sortItems<T>(
  items: T[],
  sortBy: string | null,
  sortOrder: 'asc' | 'desc',
  getters?: Record<string, (item: T) => string | number | Date | null | undefined>
): T[] {
  if (!sortBy) return items;
  const getter = getters?.[sortBy];
  return [...items].sort((a, b) => {
    const rawA = getter ? getter(a) : (a as any)?.[sortBy];
    const rawB = getter ? getter(b) : (b as any)?.[sortBy];

    if (rawA == null && rawB == null) return 0;
    if (rawA == null) return 1;
    if (rawB == null) return -1;

    let cmp = 0;
    if (typeof rawA === 'number' && typeof rawB === 'number') {
      cmp = rawA - rawB;
    } else if (rawA instanceof Date || rawB instanceof Date) {
      cmp = new Date(rawA as any).getTime() - new Date(rawB as any).getTime();
    } else {
      cmp = String(rawA).localeCompare(String(rawB), undefined, { numeric: true, sensitivity: 'base' });
    }
    return sortOrder === 'asc' ? cmp : -cmp;
  });
}

function getVisiblePages(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export function PaginationControls({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  itemLabel = 'records',
  className,
  compact = false,
}: PaginationControlsProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startRecord = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endRecord = Math.min(safePage * pageSize, totalItems);
  const visiblePages = getVisiblePages(safePage, totalPages);

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-[var(--color-border)] bg-[var(--color-muted-surface)]/50 text-xs text-[var(--color-text-secondary)]',
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-space-grotesk font-medium text-[var(--color-text-secondary)]">
          Showing{' '}
          <strong className="text-[var(--color-text-primary)]">{startRecord}</strong>
          {'–'}
          <strong className="text-[var(--color-text-primary)]">{endRecord}</strong> of{' '}
          <strong className="text-[var(--color-text-primary)]">{totalItems.toLocaleString()}</strong>{' '}
          {itemLabel}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <span>Rows:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="compact-select h-7 rounded-input border border-[var(--color-input-border)] bg-[var(--color-input-bg)] px-2 text-xs font-semibold text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B] dark:focus:border-[#5FA8D3] cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-1.5">
        <span className="text-[11px] font-space-grotesk text-[var(--color-text-muted)] mr-2">
          Page <strong className="text-[var(--color-text-primary)]">{safePage}</strong> / {totalPages}
        </span>

        {!compact && (
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={safePage <= 1}
            aria-label="First page"
            className="h-8 w-8 rounded-button border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="h-8 px-2.5 rounded-button border border-[var(--color-border)] bg-[var(--color-surface)] inline-flex items-center gap-1 font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        {!compact && (
          <div className="hidden md:flex items-center gap-1">
            {visiblePages.map((p, idx) =>
              p === 'ellipsis' ? (
                <span key={`e-${idx}`} className="px-1.5 text-[var(--color-text-muted)]">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPageChange(p)}
                  aria-current={p === safePage ? 'page' : undefined}
                  className={cn(
                    'h-8 min-w-8 px-2 rounded-button text-xs font-space-grotesk font-semibold border transition-colors cursor-pointer',
                    p === safePage
                      ? 'bg-[#1F5F8B] text-white border-[#1F5F8B] dark:bg-[#D8C4A5] dark:text-[#07111C] dark:border-[#D8C4A5]'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)] hover:bg-[var(--color-hover-bg)]'
                  )}
                >
                  {p}
                </button>
              )
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
          className="h-8 px-2.5 rounded-button border border-[var(--color-border)] bg-[var(--color-surface)] inline-flex items-center gap-1 font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>

        {!compact && (
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={safePage >= totalPages}
            aria-label="Last page"
            className="h-8 w-8 rounded-button border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
