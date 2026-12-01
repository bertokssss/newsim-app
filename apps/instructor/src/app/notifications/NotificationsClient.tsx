'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Info,
  BookOpen,
  Award,
  CalendarCheck2,
  CalendarDays,
  ExternalLink,
  Sparkles
} from 'lucide-react';
import { PaginationControls, paginateItems } from '@newsim/ui';

const easeCurve: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function NotificationsClient() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/instructor/notifications');
      const json = await res.json();
      if (json.success) {
        setNotifications(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      await fetch('/api/instructor/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch('/api/instructor/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error(err);
    }
  };

  const filtered = notifications.filter((n) => {
    if (severityFilter !== 'ALL' && n.severity !== severityFilter) return false;
    if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false;
    return true;
  });

  useEffect(() => {
    setPage(1);
  }, [severityFilter, categoryFilter]);

  const paginated = paginateItems(filtered, page, pageSize);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const getCategoryBadgeClass = (category?: string) => {
    switch (category) {
      case 'SCHEDULE':
      case 'BATCH':
        return 'bg-[#1F5F8B]/10 text-[#1F5F8B] dark:bg-[#5FA8D3]/15 dark:text-[#D8C4A5] border-[#1F5F8B]/20 dark:border-[#5FA8D3]/30';
      case 'ATTENDANCE':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'ASSESSMENT':
      case 'PRACTICAL':
        return 'bg-[#1F5F8B]/10 text-[#1F5F8B] dark:bg-[#5FA8D3]/15 dark:text-[#D8C4A5] border-[#1F5F8B]/20 dark:border-[#5FA8D3]/30';
      case 'PROGRESS':
        return 'bg-[#1F5F8B]/10 text-[#1F5F8B] dark:bg-[#1F5F8B]/20 dark:text-[#5FA8D3] border-[#1F5F8B]/20 dark:border-[#5FA8D3]/30';
      case 'CERTIFICATION':
        return 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200 dark:border-teal-800';
      case 'SECURITY':
      case 'ACCOUNT':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  const getPriorityBadgeClass = (priority?: string, severity?: string) => {
    if (priority === 'HIGH' || severity === 'CRITICAL') {
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    }
    if (priority === 'MEDIUM' || severity === 'WARNING') {
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
    return 'bg-[#1F5F8B]/10 text-[#1F5F8B] dark:bg-[#1F5F8B]/20 dark:text-[#5FA8D3] border-[#1F5F8B]/20 dark:border-[#5FA8D3]/30';
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header Banner */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: easeCurve }}
        className="relative overflow-hidden rounded-card p-6 sm:p-8 bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm"
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-mono font-bold uppercase tracking-wider bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/20">
                Instruction Dispatch
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC] tracking-tight font-heading">
              Teaching Notifications & Alerts
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#CBD5E1] max-w-xl leading-relaxed font-sans">
              Stay informed on new trainee cohort assignments, practical submissions requiring evaluation scoring, and timetable updates.
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] text-white font-semibold text-xs shadow-md shadow-[#1F5F8B]/20 transition-all active:scale-[0.98] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Mark All as Read ({unreadCount})</span>
            </button>
          )}
        </div>
      </motion.div>

      {/* Filter Pills */}
      <div className="p-4 rounded-panel bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {['ALL', 'CRITICAL', 'WARNING', 'INFO'].map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 rounded-button text-xs font-mono font-semibold uppercase transition-all cursor-pointer ${
                severityFilter === sev
                  ? 'bg-[#1F5F8B] text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-[#CBD5E1] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400">Category:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-input text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              <option value="SCHEDULE">Schedule & Leaves</option>
              <option value="BATCH">Batch</option>
              <option value="ENROLLMENT">Batch Roster</option>
              <option value="ATTENDANCE">Attendance</option>
              <option value="ASSESSMENT">Assessment</option>
              <option value="PRACTICAL">Practical</option>
              <option value="PROGRESS">Progress</option>
              <option value="CERTIFICATION">Certification</option>
              <option value="ACCOUNT">Account</option>
              <option value="SECURITY">Security</option>
            </select>
          </div>

          <span className="text-xs font-mono text-slate-400 hidden sm:inline">
            {filtered.length} Notifications Listed
          </span>
        </div>
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {loading ? (
          <div className="py-12 text-center text-slate-400 font-mono text-xs">
            Loading dispatch feed...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400 font-mono text-xs">
            No notifications in this category.
          </div>
        ) : (
          paginated.items.map((n, idx) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              className={`p-5 rounded-card border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                n.isRead
                  ? 'bg-white/60 dark:bg-[#0E1B2A] border-slate-200/80 dark:border-slate-800 opacity-80'
                  : 'bg-white dark:bg-[#0E1B2A] border-[#1F5F8B]/20 shadow-sm ring-1 ring-[#1F5F8B]/10'
              }`}
            >
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <div
                  className={`w-10 h-10 rounded-icon flex items-center justify-center text-white shrink-0 mt-0.5 shadow-md ${
                    n.severity === 'CRITICAL' || n.priority === 'HIGH'
                      ? 'bg-gradient-to-br from-rose-500 to-red-600'
                      : n.severity === 'WARNING' || n.priority === 'MEDIUM'
                      ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                      : 'bg-[#1F5F8B]'
                  }`}
                >
                  <Bell className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-[#F8FAFC] font-heading">
                      {n.title}
                    </h3>
                    {n.category && (
                      <span className={`px-2 py-0.5 rounded-badge text-[10px] font-mono font-bold border ${getCategoryBadgeClass(n.category)}`}>
                        {n.category}
                      </span>
                    )}
                    {n.priority && (
                      <span className={`px-2 py-0.5 rounded-badge text-[10px] font-mono font-bold border ${getPriorityBadgeClass(n.priority, n.severity)}`}>
                        {n.priority}
                      </span>
                    )}
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#1F5F8B] animate-pulse" title="Unread" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#CBD5E1] mt-1 max-w-2xl leading-relaxed">
                    {n.message}
                  </p>
                  <div className="mt-2 flex items-center gap-3 text-[11px] font-mono text-slate-400">
                    <span>{new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(n.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                {n.link && (
                  <Link
                    href={n.link}
                    className="px-3 py-1.5 rounded-button bg-slate-100 dark:bg-slate-800 hover:bg-[#1F5F8B] hover:text-white text-xs font-mono font-bold transition-colors inline-flex items-center gap-1.5"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    onClick={() => handleMarkAsRead(n.id)}
                    className="p-1.5 rounded-button text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                    title="Mark as read"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </motion.div>
          ))
        )}
      </div>

      {!loading && (
        <div className="rounded-panel overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1B2A] shadow-sm">
          <PaginationControls
            page={paginated.page}
            pageSize={pageSize}
            totalItems={paginated.totalItems}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            itemLabel="notifications"
            className="border-t-0"
          />
        </div>
      )}
    </div>
  );
}

