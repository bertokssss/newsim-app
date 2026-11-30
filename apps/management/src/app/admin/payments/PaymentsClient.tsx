'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  CheckCircle2,
  XCircle,
  Download,
  X,
  ShieldCheck,
  Store,
  CreditCard,
} from 'lucide-react';
import {
  DataTable,
  type DataTableColumn,
  StatusBadge,
  UserAvatar,
  toast,
  confirmDialog,
} from '@newsim/ui';

const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function PaymentsClient() {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [sortBy, setSortBy] = useState<string | null>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [selectedPayment, setSelectedPayment] = useState<any | null>(null);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, methodFilter, channelFilter, pageSize]);

  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      const query = new URLSearchParams();
      if (debouncedSearch) query.set('search', debouncedSearch);
      if (statusFilter !== 'ALL') query.set('status', statusFilter);
      if (methodFilter !== 'ALL') query.set('method', methodFilter);
      if (channelFilter !== 'ALL') query.set('channel', channelFilter);
      query.set('page', String(page));
      query.set('pageSize', String(pageSize));
      if (sortBy) query.set('sortBy', sortBy);
      query.set('sortOrder', sortOrder);

      const res = await fetch(`/api/admin/payments?${query.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (json.success) {
        setPayments(json.data || []);
        setTotalItems(json.pagination?.total ?? (json.data?.length || 0));
      } else {
        toast.error(json.error || 'Failed to load payment records.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Network error while loading payments.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, methodFilter, channelFilter, page, pageSize, sortBy, sortOrder]);

  useEffect(() => {
    void fetchPayments();
  }, [fetchPayments]);

  const handleSortChange = (key: string) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortOrder('desc');
    }
  };

  const handleVerify = async (status: 'VERIFIED' | 'REJECTED') => {
    if (!selectedPayment) return;

    const ok = await confirmDialog({
      title: status === 'VERIFIED' ? 'Approve Payment & Activate Enrollment?' : 'Reject Payment & Flag Refundable?',
      message:
        status === 'VERIFIED'
          ? `Approve payment ${selectedPayment.paymentNo} (₱${Number(selectedPayment.amount || 0).toLocaleString()}) for ${selectedPayment.traineeName}? This will immediately mark the trainee as ENROLLED.`
          : `Reject payment ${selectedPayment.paymentNo} for ${selectedPayment.traineeName}? The enrollment will be rejected and the transaction marked REFUNDABLE.`,
      confirmText: status === 'VERIFIED' ? 'Approve & Enroll' : 'Reject Payment',
      cancelText: 'Cancel',
      variant: status === 'VERIFIED' ? 'primary' : 'danger',
    });
    if (!ok) return;

    try {
      setSubmitting(true);
      const res = await fetch(`/api/admin/payments/${selectedPayment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          remarks,
          action: status === 'VERIFIED' ? 'APPROVE' : 'REJECT',
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success(
          status === 'VERIFIED'
            ? `Payment ${selectedPayment.paymentNo} approved! Trainee has been marked as ENROLLED.`
            : `Payment ${selectedPayment.paymentNo} rejected and flagged as REFUNDABLE.`
        );
        setVerifyModalOpen(false);
        setSelectedPayment(null);
        setRemarks('');
        void fetchPayments();
      } else {
        toast.error(json.error || 'Failed to update payment status.');
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'Network error while processing payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<any>[] = [
    {
      key: 'paymentNo',
      header: 'Reference & Receipt',
      render: (p) => (
        <div className="space-y-0.5">
          <div className="font-mono font-bold text-[var(--color-heading)]">{p.paymentNo}</div>
          {p.receiptNumber && (
            <div className="text-[11px] font-mono text-[#1F5F8B] dark:text-[#5FA8D3]">
              {p.receiptNumber}
            </div>
          )}
          <div className="text-[10px] text-[var(--color-text-muted)]">
            {p.createdAt ? new Date(p.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'traineeName',
      header: 'Trainee',
      sortable: true,
      render: (p) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <UserAvatar
            src={p.traineeAvatarUrl}
            name={p.traineeName}
            alt={p.traineeName || 'Trainee'}
            className="w-8 h-8 rounded-full shrink-0"
          />
          <div className="min-w-0">
            <div className="font-semibold text-[var(--color-heading)] truncate">{p.traineeName}</div>
            <div className="text-[11px] text-[var(--color-text-muted)] truncate">{p.traineeEmail}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'courseTitle',
      header: 'Course / Program',
      render: (p) => (
        <div className="max-w-[220px]">
          <div className="font-semibold text-[var(--color-text-primary)] truncate">{p.courseTitle}</div>
          {p.courseCode && (
            <div className="text-[11px] font-space-grotesk text-[var(--color-text-muted)]">{p.courseCode}</div>
          )}
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Channel & Method',
      sortable: true,
      render: (p) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge
            status={(p.paymentChannel || 'ONLINE') === 'WALK_IN' ? 'ACTIVE' : 'PENDING'}
            label={(p.paymentChannel || 'ONLINE') === 'WALK_IN' ? 'WALK-IN' : 'ONLINE'}
          />
          <span className="text-[11px] font-space-grotesk font-semibold text-[var(--color-text-secondary)]">
            {p.method}
          </span>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      align: 'right',
      render: (p) => (
        <span className="font-space-grotesk font-bold text-[var(--color-heading)]">
          ₱{Number(p.amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (p) => <StatusBadge status={p.status} dot />,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (p) => (
        <button
          type="button"
          onClick={() => {
            setSelectedPayment(p);
            setRemarks(p.notes || '');
            setVerifyModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button border border-[var(--color-border)] bg-[var(--color-muted-surface)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#1F5F8B] dark:text-[#5FA8D3]" />
          <span>{p.status === 'PENDING' ? 'Verify' : 'Inspect'}</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header Banner */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: easeCurve }}
        className="relative overflow-hidden rounded-card p-6 bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs"
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-space-grotesk font-bold uppercase tracking-wider bg-[#1F5F8B]/12 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/25">
                Financial Operations
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-heading)] tracking-tight font-heading">
              Payment Processing &amp; Verification
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] max-w-2xl">
              Verify Online (PayMongo GCash/PayMaya) and Walk-In (Cash, GCash, PayMaya) tuition transactions, inspect receipts, and activate trainee enrollments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/admin/walk-in"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:hover:bg-[#cbb28d] text-white dark:text-[#07111C] font-semibold text-xs shadow-xs transition-all"
            >
              <Store className="w-4 h-4" />
              <span>Walk-In Payment Kiosk</span>
            </Link>
            <a
              href="/api/admin/reports?type=PAYMENTS&format=csv"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-[var(--color-muted-surface)] border border-[var(--color-border)] hover:bg-[var(--color-hover-bg)] text-[var(--color-text-primary)] font-semibold text-xs transition-all"
            >
              <Download className="w-4 h-4 text-[#1F5F8B] dark:text-[#5FA8D3]" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>
      </motion.div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-panel bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search payment no., receipt, reference, trainee..."
            className="w-full pl-9 pr-4 py-2 rounded-search bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] outline-none focus:border-[#1F5F8B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {['ALL', 'PENDING', 'VERIFIED', 'REJECTED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-button text-xs font-space-grotesk font-semibold uppercase cursor-pointer transition-colors ${
                  statusFilter === st
                    ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                    : 'bg-[var(--color-muted-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            aria-label="Filter by enrollment channel"
            className="px-2.5 py-1.5 rounded-dropdown bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none"
          >
            <option value="ALL">All Channels</option>
            <option value="ONLINE">Online Enrollment</option>
            <option value="WALK_IN">Walk-In Kiosk</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by payment method"
            className="px-2.5 py-1.5 rounded-dropdown bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none"
          >
            <option value="ALL">All Methods</option>
            <option value="CASH">Cash</option>
            <option value="GCASH">GCash</option>
            <option value="PAYMAYA">PayMaya / Maya</option>
            <option value="QR_PH">QR Ph</option>
          </select>
        </div>
      </div>

      {/* Paginated DataTable */}
      <DataTable
        columns={columns}
        data={payments}
        rowKey={(p) => p.id}
        loading={loading}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={handleSortChange}
        page={page}
        pageSize={pageSize}
        totalItems={totalItems}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        itemLabel="payments"
        emptyTitle="No payment transactions found"
        emptyDescription="Try clearing filters or process a new walk-in settlement using the Walk-In Payment Kiosk."
        emptyIcon={<CreditCard className="w-5 h-5" />}
      />

      {/* Payment Inspection & Verification Modal */}
      <AnimatePresence>
        {verifyModalOpen && selectedPayment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setVerifyModalOpen(false)}
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="relative w-full max-w-lg bg-[var(--color-surface)] border border-[var(--color-border)] rounded-modal p-6 shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div>
                  <h3 className="text-base font-bold text-[var(--color-heading)] font-heading">
                    Payment Transaction Review
                  </h3>
                  <p className="text-xs font-mono text-[var(--color-text-muted)]">
                    {selectedPayment.paymentNo}
                    {selectedPayment.receiptNumber ? ` • ${selectedPayment.receiptNumber}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyModalOpen(false)}
                  className="p-1.5 rounded-button text-[var(--color-text-muted)] hover:bg-[var(--color-hover-bg)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                  <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">Trainee</span>
                  <strong className="text-[var(--color-heading)]">{selectedPayment.traineeName}</strong>
                  <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                    {selectedPayment.traineeEmail}
                  </div>
                </div>
                <div className="p-3 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                  <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">Amount</span>
                  <strong className="text-base font-space-grotesk text-[#1F5F8B] dark:text-[#D8C4A5]">
                    ₱{Number(selectedPayment.amount || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </strong>
                  <div className="text-[11px] text-[var(--color-text-muted)]">
                    {selectedPayment.method} • {selectedPayment.paymentChannel || 'ONLINE'}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Course / Program:</span>
                  <strong className="text-[var(--color-heading)]">{selectedPayment.courseTitle}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Status:</span>
                  <StatusBadge status={selectedPayment.status} dot />
                </div>
                {selectedPayment.referenceNumber && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-text-muted)]">Gateway / Counter Ref:</span>
                    <span className="font-mono text-[var(--color-text-primary)]">
                      {selectedPayment.referenceNumber}
                    </span>
                  </div>
                )}
              </div>

              {selectedPayment.status === 'PENDING' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                      Verification Remarks (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Enter verification notes or rejection reason..."
                      className="w-full p-2.5 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleVerify('REJECTED')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-button bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject (Refundable)</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleVerify('VERIFIED')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve &amp; Enroll</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
