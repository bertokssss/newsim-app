'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  RefreshCw,
  Eye,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
} from 'lucide-react';
import { DataTable, type DataTableColumn } from './data-table';
import { paginateItems, sortItems } from './pagination-controls';
import { StatusBadge } from './status-badge';
import { toast } from './toast-system';
import { confirmDialog } from './confirm-dialog';

export interface ExamViolationEntry {
  id: string;
  type: string;
  severity: string;
  occurredAt: string;
  details?: Record<string, unknown>;
}

export interface ExamMonitorAttempt {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  traineeId: string;
  traineeName: string;
  traineeEmail?: string;
  traineeSrn?: string;
  attemptNumber: number;
  status: string;
  score: number | null;
  passed: boolean;
  startedAt: string;
  submittedAt: string | null;
  violationCount: number;
  maxViolations: number;
  flaggedForReview: boolean;
  flagReason: string | null;
  reviewStatus: string;
  reviewNotes: string;
  violations: ExamViolationEntry[];
}

export interface ExamSecurityMonitorPanelProps {
  endpoint: string;
  title?: string;
  subtitle?: string;
  canReview?: boolean;
}

export function ExamSecurityMonitorPanel({
  endpoint,
  title = 'Examination Security & Anti-Cheating Monitor',
  subtitle = 'Review flagged exam sessions, browser focus/tab-switch logs, attempt timestamps, and review resolutions.',
  canReview = true,
}: ExamSecurityMonitorPanelProps) {
  const [attempts, setAttempts] = useState<ExamMonitorAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'FLAGGED' | 'WITH_VIOLATIONS' | 'IN_PROGRESS' | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState<string | null>('violationCount');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [selectedAttempt, setSelectedAttempt] = useState<ExamMonitorAttempt | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchMonitorData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(endpoint, { cache: 'no-store' });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setAttempts(json.data);
      } else {
        toast.error(json.error || 'Failed to load exam security logs');
      }
    } catch {
      toast.error('Network error loading exam security telemetry');
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    void fetchMonitorData();
  }, [fetchMonitorData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attempts.filter((item) => {
      if (filterMode === 'FLAGGED' && !item.flaggedForReview) return false;
      if (filterMode === 'WITH_VIOLATIONS' && item.violationCount <= 0) return false;
      if (filterMode === 'IN_PROGRESS' && item.status !== 'IN_PROGRESS') return false;

      if (!q) return true;
      return (
        item.traineeName.toLowerCase().includes(q) ||
        (item.traineeSrn || '').toLowerCase().includes(q) ||
        item.assessmentTitle.toLowerCase().includes(q) ||
        item.courseCode.toLowerCase().includes(q) ||
        item.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [attempts, filterMode, search]);

  const sorted = useMemo(() => {
    return sortItems(filtered, sortBy, sortOrder, {
      traineeName: (a) => a.traineeName,
      violationCount: (a) => a.violationCount,
      startedAt: (a) => a.startedAt,
      score: (a) => a.score ?? -1,
      reviewStatus: (a) => a.reviewStatus,
    });
  }, [filtered, sortBy, sortOrder]);

  const paginated = useMemo(() => paginateItems(sorted, page, pageSize), [sorted, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [filterMode, search, pageSize]);

  const handleSortChange = (key: string) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortOrder('desc');
    }
  };

  const handleReviewAction = async (
    reviewStatus: 'CLEARED' | 'CONFIRMED_VIOLATION' | 'INVALIDATED'
  ) => {
    if (!selectedAttempt) return;

    if (reviewStatus === 'INVALIDATED') {
      const ok = await confirmDialog({
        title: 'Invalidate Examination Attempt?',
        message: `Invalidating ${selectedAttempt.traineeName}'s attempt for "${selectedAttempt.assessmentTitle}" will set their attempt score to 0%, mark it as FAILED, and recalculate their course grade. Proceed?`,
        confirmText: 'Invalidate Attempt',
        cancelText: 'Cancel',
        variant: 'danger',
      });
      if (!ok) return;
    }

    try {
      setSubmittingReview(true);
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: selectedAttempt.id,
          reviewStatus,
          reviewNotes,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        toast.error(json.error || 'Failed to save exam security decision');
        return;
      }

      toast.success(
        reviewStatus === 'CLEARED'
          ? 'Attempt cleared and unflagged.'
          : reviewStatus === 'CONFIRMED_VIOLATION'
          ? 'Violation confirmed on record.'
          : 'Attempt invalidated and grade updated.'
      );
      setSelectedAttempt(null);
      setReviewNotes('');
      await fetchMonitorData();
    } catch {
      toast.error('Network error updating exam review status');
    } finally {
      setSubmittingReview(false);
    }
  };

  const flaggedCount = attempts.filter((a) => a.flaggedForReview).length;
  const activeCount = attempts.filter((a) => a.status === 'IN_PROGRESS').length;
  const withViolationsCount = attempts.filter((a) => a.violationCount > 0).length;

  const columns: DataTableColumn<ExamMonitorAttempt>[] = [
    {
      key: 'traineeName',
      header: 'Trainee',
      sortable: true,
      render: (row) => (
        <div className="min-w-0">
          <div className="font-semibold text-[var(--color-text-primary)] truncate">
            {row.traineeName}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] font-space-grotesk truncate">
            {row.traineeSrn ? `SRN: ${row.traineeSrn}` : row.traineeEmail || 'Trainee'}
          </div>
        </div>
      ),
    },
    {
      key: 'assessmentTitle',
      header: 'Assessment & Course',
      render: (row) => (
        <div className="min-w-0 max-w-[240px]">
          <div className="font-semibold text-[var(--color-text-primary)] truncate">
            {row.assessmentTitle}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] truncate">
            {row.courseCode ? `${row.courseCode} • ` : ''}
            {row.courseTitle}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Exam Status',
      render: (row) => (
        <div className="space-y-1">
          <StatusBadge status={row.status} />
          {row.score !== null && row.status !== 'IN_PROGRESS' && (
            <div className="text-[11px] font-space-grotesk text-[var(--color-text-muted)]">
              Score: <strong>{row.score}%</strong>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'violationCount',
      header: 'Violations',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-space-grotesk border ${
              row.flaggedForReview || row.violationCount >= row.maxViolations
                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30'
                : row.violationCount > 0
                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
                : 'bg-[#16A34A]/12 text-[#15803D] dark:text-[#4ADE80] border-[#16A34A]/30'
            }`}
          >
            {row.violationCount} / {row.maxViolations}
          </span>
        </div>
      ),
    },
    {
      key: 'startedAt',
      header: 'Session Timestamps',
      sortable: true,
      render: (row) => (
        <div className="text-[11px] font-space-grotesk text-[var(--color-text-secondary)] space-y-0.5">
          <div>
            Start: {row.startedAt ? new Date(row.startedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'}
          </div>
          <div className="text-[var(--color-text-muted)]">
            Submit: {row.submittedAt ? new Date(row.submittedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Active'}
          </div>
        </div>
      ),
    },
    {
      key: 'reviewStatus',
      header: 'Review Status',
      sortable: true,
      render: (row) => (
        <StatusBadge
          status={row.flaggedForReview && row.reviewStatus === 'NONE' ? 'FLAGGED' : row.reviewStatus}
          dot
        />
      ),
    },
    {
      key: 'actions',
      header: 'Logs & Review',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => {
            setSelectedAttempt(row);
            setReviewNotes(row.reviewNotes || '');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-muted-surface)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-[#1F5F8B] dark:text-[#5FA8D3]" />
          <span>Inspect ({row.violations.length})</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-[20px] bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1F5F8B] dark:text-[#5FA8D3]" />
            <h2 className="text-base font-bold font-heading text-[var(--color-heading)]">{title}</h2>
          </div>
          <p className="text-xs text-[var(--color-text-muted)]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-space-grotesk">
          <span className="px-3 py-1 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-semibold">
            Flagged: {flaggedCount}
          </span>
          <span className="px-3 py-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-semibold">
            Incidents Logged: {withViolationsCount}
          </span>
          <span className="px-3 py-1 rounded-full bg-[#1F5F8B]/12 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/25 font-semibold">
            Live Sessions: {activeCount}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-[16px] bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search trainee, SRN, course, assessment..."
            className="w-full h-9 pl-9 pr-3 rounded-[12px] bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B] dark:focus:border-[#5FA8D3]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'ALL', label: 'All Attempts' },
              { key: 'FLAGGED', label: 'Flagged Only' },
              { key: 'WITH_VIOLATIONS', label: 'Has Violations' },
              { key: 'IN_PROGRESS', label: 'Active Now' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterMode(f.key)}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold cursor-pointer transition-colors ${
                filterMode === f.key
                  ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                  : 'bg-[var(--color-muted-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)]'
              }`}
            >
              {f.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => void fetchMonitorData()}
            disabled={loading}
            aria-label="Refresh exam monitoring table"
            className="h-8 w-8 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-muted-surface)] flex items-center justify-center text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={paginated.items}
        rowKey={(r) => r.id}
        loading={loading}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSortChange}
        page={paginated.page}
        pageSize={pageSize}
        totalItems={paginated.totalItems}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        itemLabel="examination attempts"
        emptyTitle="No monitored examination records"
        emptyDescription="Examination sessions, focus-loss incidents, and flagged records will appear here."
      />

      {/* Inspection & Review Modal */}
      {selectedAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[20px] bg-[var(--color-surface)] border border-[var(--color-border)] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={
                      selectedAttempt.flaggedForReview && selectedAttempt.reviewStatus === 'NONE'
                        ? 'FLAGGED'
                        : selectedAttempt.reviewStatus
                    }
                    dot
                  />
                  <span className="text-xs font-space-grotesk text-[var(--color-text-muted)]">
                    Attempt #{selectedAttempt.attemptNumber}
                  </span>
                </div>
                <h3 className="text-lg font-bold font-heading text-[var(--color-heading)]">
                  {selectedAttempt.traineeName} — {selectedAttempt.assessmentTitle}
                </h3>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {selectedAttempt.courseCode} • {selectedAttempt.courseTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAttempt(null)}
                className="p-1.5 rounded-[10px] text-[var(--color-text-muted)] hover:bg-[var(--color-hover-bg)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">Score</span>
                <strong className="text-sm text-[var(--color-text-primary)]">
                  {selectedAttempt.score !== null ? `${selectedAttempt.score}%` : 'In Progress'}
                </strong>
              </div>
              <div className="p-3 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">Violations</span>
                <strong className="text-sm text-rose-600 dark:text-rose-400">
                  {selectedAttempt.violationCount} / {selectedAttempt.maxViolations}
                </strong>
              </div>
              <div className="p-3 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">Started</span>
                <strong className="text-[11px] text-[var(--color-text-primary)]">
                  {new Date(selectedAttempt.startedAt).toLocaleString()}
                </strong>
              </div>
              <div className="p-3 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">Submitted</span>
                <strong className="text-[11px] text-[var(--color-text-primary)]">
                  {selectedAttempt.submittedAt ? new Date(selectedAttempt.submittedAt).toLocaleString() : 'Not Submitted'}
                </strong>
              </div>
            </div>

            {selectedAttempt.flagReason && (
              <div className="p-3.5 rounded-[12px] bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{selectedAttempt.flagReason}</span>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] font-space-grotesk flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Detected Security &amp; Focus Incident Timeline ({selectedAttempt.violations.length})</span>
              </h4>

              {selectedAttempt.violations.length === 0 ? (
                <div className="p-4 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
                  No browser focus or shortcut violations were recorded during this session.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {selectedAttempt.violations.map((v) => (
                    <div
                      key={v.id}
                      className="p-3 rounded-[12px] bg-[var(--color-muted-surface)] border border-[var(--color-border)] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[var(--color-text-primary)]">
                            {v.type.replace(/_/g, ' ')}
                          </span>
                          <StatusBadge status={v.severity === 'CRITICAL' ? 'FLAGGED' : 'PENDING'} label={v.severity} />
                        </div>
                        {typeof v.details?.reason === 'string' && (
                          <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                            {v.details.reason}
                          </p>
                        )}
                        {typeof v.details?.key === 'string' && (
                          <p className="text-[11px] text-[var(--color-text-muted)] font-mono">
                            Key combination: {v.details.altKey ? 'Alt+' : ''}
                            {v.details.ctrlKey ? 'Ctrl+' : ''}
                            {v.details.metaKey ? 'Meta+' : ''}
                            {v.details.shiftKey ? 'Shift+' : ''}
                            {v.details.key}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-space-grotesk text-[var(--color-text-muted)] shrink-0">
                        {new Date(v.occurredAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canReview && (
              <div className="space-y-3 pt-3 border-t border-[var(--color-border)]">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-muted)] mb-1 font-space-grotesk">
                    Instructor / Admin Review Decision Notes
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Document review findings (e.g. verified accidental focus loss vs confirmed external aid)..."
                    className="w-full p-3 rounded-[12px] bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleReviewAction('CLEARED')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#16A34A]/12 text-[#15803D] dark:text-[#4ADE80] border border-[#16A34A]/30 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Clear &amp; Accept</span>
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleReviewAction('CONFIRMED_VIOLATION')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Confirm Incident</span>
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleReviewAction('INVALIDATED')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Invalidate Attempt (0%)</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
