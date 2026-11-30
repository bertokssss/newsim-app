'use client';

import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox } from 'lucide-react';
import { cn } from '@newsim/utils';
import { PaginationControls } from './pagination-controls';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  sortKey?: string;
  className?: string;
  headerClassName?: string;
  render: (row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ReactNode;
  emptyAction?: React.ReactNode;
  sortBy?: string | null;
  sortOrder?: 'asc' | 'desc';
  onSortChange?: (sortKey: string) => void;
  page?: number;
  pageSize?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  itemLabel?: string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  className?: string;
  skeletonRows?: number;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  emptyIcon,
  emptyAction,
  sortBy,
  sortOrder = 'asc',
  onSortChange,
  page,
  pageSize = 10,
  totalItems,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'records',
  onRowClick,
  rowClassName,
  className,
  skeletonRows = 6,
}: DataTableProps<T>) {
  const showPagination = typeof page === 'number' && typeof onPageChange === 'function';
  const resolvedTotal = typeof totalItems === 'number' ? totalItems : data.length;

  return (
    <div
      className={cn(
        'rounded-[20px] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs overflow-hidden',
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[var(--color-muted-surface)]/75 border-b border-[var(--color-border)] text-[var(--color-text-muted)] font-space-grotesk uppercase tracking-wider text-[11px]">
            <tr>
              {columns.map((col) => {
                const effectiveSortKey = col.sortKey || col.key;
                const isSorted = col.sortable && sortBy === effectiveSortKey;
                const alignClass =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';

                return (
                  <th
                    key={col.key}
                    className={cn(
                      'py-3.5 px-4 font-semibold whitespace-nowrap select-none',
                      alignClass,
                      col.headerClassName
                    )}
                  >
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(effectiveSortKey)}
                        className={cn(
                          'inline-flex items-center gap-1.5 hover:text-[var(--color-text-primary)] transition-colors cursor-pointer uppercase',
                          col.align === 'right' && 'flex-row-reverse',
                          isSorted && 'text-[#1F5F8B] dark:text-[#D8C4A5]'
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {loading ? (
              Array.from({ length: skeletonRows }).map((_, rIdx) => (
                <tr key={`sk-${rIdx}`} className="animate-pulse">
                  {columns.map((col) => (
                    <td key={col.key} className="py-3.5 px-4">
                      <div
                        className={cn(
                          'h-4 rounded-[6px] bg-slate-200/80 dark:bg-white/10',
                          col.align === 'right' ? 'w-20 ml-auto' : 'w-3/4'
                        )}
                      />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-12 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-sm mx-auto space-y-2.5">
                    <div className="w-11 h-11 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)]">
                      {emptyIcon || <Inbox className="w-5 h-5" />}
                    </div>
                    <p className="text-sm font-semibold text-[var(--color-heading)] font-heading">
                      {emptyTitle}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                      {emptyDescription}
                    </p>
                    {emptyAction && <div className="pt-1">{emptyAction}</div>}
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, idx) => (
                <tr
                  key={rowKey(row, idx)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'transition-colors hover:bg-[var(--color-hover-bg)]/70',
                    onRowClick && 'cursor-pointer',
                    rowClassName?.(row)
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'py-3.5 px-4 text-[var(--color-text-primary)] align-middle',
                        col.align === 'right' && 'text-right',
                        col.align === 'center' && 'text-center',
                        col.className
                      )}
                    >
                      {col.render(row, idx)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showPagination && (
        <PaginationControls
          page={page!}
          pageSize={pageSize}
          totalItems={resolvedTotal}
          onPageChange={onPageChange!}
          onPageSizeChange={onPageSizeChange}
          itemLabel={itemLabel}
        />
      )}
    </div>
  );
}
