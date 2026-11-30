'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Plus,
  X,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  ClipboardCheck,
} from 'lucide-react';
import {
  ExamSecurityMonitorPanel,
  PaginationControls,
  paginateItems,
  StatusBadge,
  toast,
} from '@newsim/ui';

const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function AssessmentsClient() {
  const [activeTab, setActiveTab] = useState<'ASSESSMENTS' | 'SECURITY'>('ASSESSMENTS');
  const [assessments, setAssessments] = useState<any[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    courseId: '',
    type: 'WRITTEN',
    totalPoints: '100',
    passingScore: '75',
    durationMinutes: '60',
    antiCheatEnabled: true,
    maxViolations: '3',
  });

  const fetchAssessments = async () => {
    try {
      setLoading(true);
      const query = new URLSearchParams();
      if (search) query.set('search', search);
      if (typeFilter !== 'ALL') query.set('type', typeFilter);

      const res = await fetch(`/api/admin/assessments?${query.toString()}`);
      const json = await res.json();
      if (json.success) {
        setAssessments(json.data || []);
      } else {
        toast.error(json.error || 'Failed to load assessments.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Network error while loading assessments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessments();
  }, [search, typeFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, pageSize]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/courses?limit=200');
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setCourses(json.data);
          setFormData((prev) =>
            prev.courseId ? prev : { ...prev, courseId: json.data[0]?.id || '' }
          );
        }
      } catch (err) {
        console.error('Failed to load courses for assessments:', err);
      }
    })();
  }, []);

  const paginated = useMemo(
    () => paginateItems(assessments, page, pageSize),
    [assessments, page, pageSize]
  );

  const totalFlagged = useMemo(
    () => assessments.reduce((acc, item) => acc + (Number(item.flaggedCount) || 0), 0),
    [assessments]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.courseId) {
      toast.warning('Please select a course before creating an assessment.');
      return;
    }
    try {
      setSaving(true);
      const res = await fetch('/api/admin/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          maxViolations: Math.min(20, Math.max(1, Number(formData.maxViolations) || 3)),
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.success('Assessment created successfully with anti-cheating configuration.');
        setCreateModalOpen(false);
        setFormData({
          title: '',
          courseId: courses[0]?.id || '',
          type: 'WRITTEN',
          totalPoints: '100',
          passingScore: '75',
          durationMinutes: '60',
          antiCheatEnabled: true,
          maxViolations: '3',
        });
        fetchAssessments();
      } else {
        toast.error(json.error || 'Failed to create assessment.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Network error while saving assessment.');
    } finally {
      setSaving(false);
    }
  };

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
                Evaluation &amp; Exam Security
              </span>
              {totalFlagged > 0 && (
                <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-space-grotesk font-bold uppercase tracking-wider bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                  {totalFlagged} Flagged For Review
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-heading)] tracking-tight font-heading">
              Assessment Management
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] max-w-2xl">
              Manage STCW written exams, quizzes, practical evaluations, anti-cheating thresholds, and flagged examination reviews.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:hover:bg-[#cbb28d] text-white dark:text-[#07111C] font-semibold text-xs shadow-xs transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Assessment</span>
          </button>
        </div>
      </motion.div>

      {/* Tab Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-panel bg-[var(--color-surface)] border border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => setActiveTab('ASSESSMENTS')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-button text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'ASSESSMENTS'
              ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)]'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>Assessments Catalog ({assessments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SECURITY')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-button text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'SECURITY'
              ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Exam Security &amp; Anti-Cheating Monitor</span>
          {totalFlagged > 0 && (
            <span className="px-1.5 py-0.5 rounded-badge text-[10px] font-bold bg-rose-600 text-white">
              {totalFlagged}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'SECURITY' ? (
        <ExamSecurityMonitorPanel
          endpoint="/api/admin/assessments/security-monitor"
          title="Examination Security & Anti-Cheating Monitor"
          subtitle="Inspect trainee examination sessions, Alt+Tab / tab-switch / window-blur violation logs, timestamps, and resolve flagged records."
          canReview={true}
        />
      ) : (
        <>
          {/* Filter and Search Bar */}
          <div className="p-4 rounded-panel bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assessments by code, title, course..."
                className="w-full pl-9 pr-4 py-2 rounded-search bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] outline-none focus:border-[#1F5F8B] dark:focus:border-[#5FA8D3] transition-colors"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {['ALL', 'FINAL', 'PRACTICAL', 'WRITTEN', 'QUIZ'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={`px-3 py-1.5 rounded-button text-xs font-space-grotesk font-semibold uppercase whitespace-nowrap transition-all cursor-pointer ${
                    typeFilter === type
                      ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                      : 'bg-[var(--color-muted-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Assessments Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {loading ? (
              [1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="p-5 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] space-y-4 animate-pulse"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-24 bg-slate-200 dark:bg-white/10 rounded-badge" />
                    <div className="h-5 w-16 bg-slate-200 dark:bg-white/10 rounded-badge" />
                  </div>
                  <div className="h-5 w-3/4 bg-slate-200 dark:bg-white/10 rounded-badge" />
                  <div className="h-3.5 w-1/2 bg-slate-100 dark:bg-white/5 rounded-badge" />
                  <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[var(--color-border)]">
                    <div className="h-10 bg-slate-100 dark:bg-white/5 rounded-panel" />
                    <div className="h-10 bg-slate-100 dark:bg-white/5 rounded-panel" />
                  </div>
                </div>
              ))
            ) : paginated.items.length === 0 ? (
              <div className="col-span-full py-12 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] text-center text-[var(--color-text-muted)] text-xs">
                No assessments found matching your search or filter.
              </div>
            ) : (
              paginated.items.map((a, idx) => (
                <motion.div
                  key={a.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: easeCurve, delay: idx * 0.03 }}
                  className="p-5 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#1F5F8B]/45 dark:hover:border-[#5FA8D3]/45 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-badge font-space-grotesk font-bold text-[11px] bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/20">
                        {a.code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {a.antiCheatEnabled !== false && (
                          <span
                            title={`Anti-cheating active (flag threshold: ${a.maxViolations || 3} violations)`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-badge text-[10px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            Max {a.maxViolations || 3}
                          </span>
                        )}
                        <StatusBadge status={a.type} />
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-[var(--color-heading)] font-heading mt-3">
                      {a.title}
                    </h3>
                    <div className="text-xs text-[var(--color-text-muted)] mt-1">
                      Course: {a.courseTitle}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                        <span className="text-[10px] text-[var(--color-text-muted)] uppercase block">
                          Passing Score
                        </span>
                        <div className="font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {a.passingScore}% ({a.totalPoints} pts)
                        </div>
                      </div>
                      <div className="p-2.5 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
                        <span className="text-[10px] text-[var(--color-text-muted)] uppercase block">
                          Time Limit
                        </span>
                        <div className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                          {a.durationMinutes} mins
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 p-3 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--color-text-muted)]">Pass Rate:</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {a.submissionsCount > 0
                            ? `${Math.round((a.passedCount / a.submissionsCount) * 100)}%`
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--color-text-muted)]">Submissions:</span>
                        <span className="font-semibold text-[var(--color-text-primary)]">
                          {a.submissionsCount}
                        </span>
                      </div>
                      {Number(a.flaggedCount || 0) > 0 && (
                        <div className="flex justify-between items-center pt-1 border-t border-[var(--color-border)]">
                          <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 font-semibold">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Flagged Attempts:
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveTab('SECURITY')}
                            className="font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            {a.flaggedCount} Review →
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex items-center justify-between text-xs">
                    <span className="text-[var(--color-text-muted)]">
                      Questions: {a.questionsCount ?? 0}
                    </span>
                    {a.courseId ? (
                      <Link
                        href={`/admin/courses/${a.courseId}`}
                        className="inline-flex items-center gap-1 text-[#1F5F8B] dark:text-[#5FA8D3] hover:underline font-semibold"
                      >
                        <span>Manage Questions</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : (
                      <span className="text-[#1F5F8B] dark:text-[#5FA8D3] font-semibold">
                        Standard STCW Format
                      </span>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </div>

          {!loading && assessments.length > 0 && (
            <div className="rounded-table border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
              <PaginationControls
                page={paginated.page}
                pageSize={pageSize}
                totalItems={paginated.totalItems}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                itemLabel="assessments"
              />
            </div>
          )}
        </>
      )}

      {/* Create Assessment Modal */}
      <AnimatePresence>
        {createModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setCreateModalOpen(false)}
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="relative w-full max-w-lg bg-[var(--color-surface)] border border-[var(--color-border)] rounded-modal p-6 shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <h3 className="text-base font-bold text-[var(--color-heading)] font-heading">
                  Add Operational Assessment
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="p-1 rounded-button text-[var(--color-text-muted)] hover:bg-[var(--color-hover-bg)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[var(--color-text-secondary)] font-space-grotesk uppercase text-[10px] font-bold mb-1">
                    Course
                  </label>
                  <select
                    required
                    value={formData.courseId}
                    onChange={(e) => setFormData({ ...formData, courseId: e.target.value })}
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                  >
                    <option value="">Select a course...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--color-text-secondary)] font-space-grotesk uppercase text-[10px] font-bold mb-1">
                    Assessment Title
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Simulator Blackout Maneuvering Evaluation"
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[var(--color-text-secondary)] font-space-grotesk uppercase text-[10px] font-bold mb-1">
                      Evaluation Type
                    </label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                    >
                      <option>PRACTICAL</option>
                      <option>FINAL</option>
                      <option>WRITTEN</option>
                      <option>QUIZ</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[var(--color-text-secondary)] font-space-grotesk uppercase text-[10px] font-bold mb-1">
                      Duration (Mins)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={formData.durationMinutes}
                      onChange={(e) => setFormData({ ...formData, durationMinutes: e.target.value })}
                      className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[var(--color-text-secondary)] font-space-grotesk uppercase text-[10px] font-bold mb-1">
                      Total Points
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formData.totalPoints}
                      onChange={(e) => setFormData({ ...formData, totalPoints: e.target.value })}
                      className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-secondary)] font-space-grotesk uppercase text-[10px] font-bold mb-1">
                      Passing Score (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={formData.passingScore}
                      onChange={(e) => setFormData({ ...formData, passingScore: e.target.value })}
                      className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                    />
                  </div>
                </div>

                {/* Anti-Cheating Controls */}
                <div className="p-3.5 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-[var(--color-heading)] flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                        <span>Enable Anti-Cheating Exam Monitoring</span>
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                        Detects tab switching, window blur, Page Visibility loss, and shortcut attempts with automatic flagging.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={formData.antiCheatEnabled}
                      onChange={(e) =>
                        setFormData({ ...formData, antiCheatEnabled: e.target.checked })
                      }
                      className="h-4 w-4 rounded-input accent-[#1F5F8B] cursor-pointer"
                    />
                  </div>

                  {formData.antiCheatEnabled && (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--color-border)]">
                      <label className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
                        Flag for Instructor/Admin Review Threshold (Violations)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={formData.maxViolations}
                        onChange={(e) =>
                          setFormData({ ...formData, maxViolations: e.target.value })
                        }
                        className="w-20 px-2.5 py-1.5 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)] text-center font-semibold outline-none focus:border-[#1F5F8B]"
                      />
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[var(--color-border)] flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="px-4 py-2 rounded-button bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:hover:bg-[#cbb28d] text-white dark:text-[#07111C] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Assessment'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
