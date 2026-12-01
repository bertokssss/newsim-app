'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Menu,
  Search,
  Bell,
  Shield,
  Activity,
  LogOut,
  Settings,
  KeyRound,
  ExternalLink,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
  Info,
  ShieldCheck
} from 'lucide-react';
import * as Avatar from '@radix-ui/react-avatar';
import {
  ThemeToggle,
  LogoutConfirmationModal,
  HeaderClock,
  NewsimBrandMark,
  fetchCachedAuthMe,
  NEWSIM_NOTIFICATIONS_SYNC_EVENT,
  type NotificationsSyncedDetail,
} from '@newsim/ui';

interface HeaderProps {
  onMobileMenuToggle: () => void;
  onOpenSearch: () => void;
  unreadNotificationsCount?: number;
}

export function Header({
  onMobileMenuToggle,
  onOpenSearch,
  unreadNotificationsCount = 0,
}: HeaderProps) {
  const router = useRouter();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Fetch current user (shared single-flight cache)
  useEffect(() => {
    let active = true;
    const loadUser = (force = false) => {
      fetchCachedAuthMe('/api/auth/me?portal=super-admin', { force })
        .then((data) => {
          if (active && data?.success && data.user) {
            setCurrentUser(data.user);
          }
        })
        .catch(() => {});
    };
    loadUser(false);
    const onUpdated = () => loadUser(true);
    window.addEventListener('profile-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('profile-updated', onUpdated);
    };
  }, []);

  const userDropdownRef = useRef<HTMLDivElement>(null);
  const notifDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(event.target as Node)) {
        setNotifDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchNotifications = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    fetch('/api/super-admin/notifications')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.data)) {
          setRecentNotifications(data.data.slice(0, 5));
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    const onSynced = (e: Event) => {
      const detail = (e as CustomEvent<NotificationsSyncedDetail>).detail;
      if (detail?.endpoint === '/api/super-admin/notifications') {
        setRecentNotifications(detail.notifications.slice(0, 5));
      }
    };
    window.addEventListener(NEWSIM_NOTIFICATIONS_SYNC_EVENT, onSynced);
    return () => window.removeEventListener(NEWSIM_NOTIFICATIONS_SYNC_EVENT, onSynced);
  }, []);

  useEffect(() => {
    if (notifDropdownOpen && recentNotifications.length === 0) {
      fetchNotifications();
    }
  }, [notifDropdownOpen]);

  const unreadCount = recentNotifications.filter((n) => !n.isRead).length;

  const handleMarkAllRead = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetch('/api/super-admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'MARK_ALL_READ' }),
      });
      setRecentNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {}
  };

  const handleNotificationClick = async (notif: any) => {
    setNotifDropdownOpen(false);
    if (!notif.isRead) {
      try {
        await fetch('/api/super-admin/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'MARK_READ', notificationId: notif.id }),
        });
        setRecentNotifications((prev) =>
          prev.map((item) => (item.id === notif.id ? { ...item, isRead: true } : item))
        );
      } catch {}
    }
    router.push(notif.link || '/super-admin/notifications');
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout?role=super_admin', { method: 'POST' });
    } catch {
      // Continue anyway
    } finally {
      router.push('/login?role=super-admin');
      router.refresh();
    }
  };

  const displayName = currentUser ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Super Admin' : 'Super Admin';
  const displayEmail = currentUser?.email || '';
  const displayRole = currentUser?.role || 'SUPER_ADMIN';
  const displayInitials = currentUser && (currentUser.firstName || currentUser.lastName)
    ? `${(currentUser.firstName?.[0] || '').toUpperCase()}${(currentUser.lastName?.[0] || '').toUpperCase()}`
    : 'SA';

  return (
    <header className="sticky top-0 z-30 h-16 pt-[env(safe-area-inset-top,0px)] bg-white/95 dark:bg-[#07111C]/95 backdrop-blur-md border-b border-[#07111C]/10 dark:border-white/[0.08] before:content-[''] before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:bg-gradient-to-r before:from-[#07111C] before:via-[#1F5F8B] before:to-[#D8C4A5] px-3 sm:px-6 flex items-center justify-between transition-colors duration-200 shadow-xs relative">
      {/* Left: Mobile Trigger, Brand & Search Trigger */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          onClick={onMobileMenuToggle}
          className="p-2 rounded-button text-slate-500 hover:text-[#07111C] dark:text-[#B8C4CF] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] lg:hidden focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          aria-label="Toggle navigation"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="lg:hidden flex items-center shrink-0">
          <NewsimBrandMark size="sm" collapsed={true} className="sm:hidden" />
          <NewsimBrandMark size="sm" portalLabel="PRO" className="hidden sm:inline-flex" />
        </div>

        {/* Global Search Trigger Bar */}
        <button
          onClick={onOpenSearch}
          className="flex items-center gap-2 px-3 py-2 rounded-search bg-[#F7F9FC] dark:bg-[#0E1B2A] border border-[#D9E2EC] dark:border-white/[0.1] text-xs text-[#4A5568] dark:text-[#B8C4CF] hover:text-[#07111C] dark:hover:text-white hover:border-[#1F5F8B]/50 dark:hover:border-[#D8C4A5]/40 transition-all w-auto sm:w-72 md:w-80 text-left group shadow-xs min-h-[38px] cursor-pointer"
        >
          <Search className="w-4 h-4 text-slate-400 group-hover:text-[#1F5F8B] dark:group-hover:text-[#D8C4A5] transition-colors shrink-0" />
          <span className="hidden sm:inline truncate">Search system, users, courses...</span>
          <span className="sm:hidden text-[11px]">Search...</span>
          <kbd className="hidden sm:inline-block ml-auto px-1.5 py-0.5 rounded-badge bg-white dark:bg-slate-900 text-[10px] font-mono text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shadow-2xs">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Live Running Time, Theme Toggle, Notifications, Super Admin Profile */}
      <div className="flex items-center gap-1.5 sm:gap-3">
        {/* Live Running Time Clock */}
        <HeaderClock />

        {/* Theme Selector (Dark, Light, System) */}
        <ThemeToggle />

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifDropdownRef}>
          <button
            onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
            className="relative p-2 rounded-button text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors focus:outline-none min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#1F5F8B] dark:bg-[#D8C4A5] text-white dark:text-[#07111C] font-mono text-[9px] font-bold flex items-center justify-center shadow-xs">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown Panel */}
          {notifDropdownOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-sm rounded-dropdown bg-white dark:bg-[#0E1B2A] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden z-50 text-slate-900 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-150">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E1B2A] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">System Alerts</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-2 py-0.5 rounded-badge bg-[#1F5F8B]/10 text-[#1F5F8B] dark:bg-[#D8C4A5]/15 dark:text-[#D8C4A5] font-mono font-medium border border-[#1F5F8B]/25 dark:border-[#D8C4A5]/30">
                    {unreadCount} new
                  </span>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-[10px] text-[#1F5F8B] dark:text-[#D8C4A5] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {recentNotifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">No recent notifications.</div>
                ) : (
                  recentNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => handleNotificationClick(notif)}
                      className={`p-3 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer ${!notif.isRead ? 'bg-[#1F5F8B]/[0.05] dark:bg-[#5FA8D3]/10' : ''}`}
                    >
                      <div className="flex items-start gap-2.5">
                        {notif.severity === 'CRITICAL' && <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />}
                        {notif.severity === 'WARNING' && <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />}
                        {notif.severity === 'INFO' && <Info className="w-4 h-4 text-[#1F5F8B] dark:text-[#5FA8D3] shrink-0 mt-0.5" />}
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-[#07111C] dark:text-white truncate">{notif.title}</div>
                          <p className="text-[#4A5568] dark:text-[#B8C4CF] text-[11px] line-clamp-2 mt-0.5">{notif.message}</p>
                          <span className="text-[10px] text-slate-400 font-space-grotesk mt-1 block">
                            {new Date(notif.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-2 border-t border-slate-100 dark:border-[#1C3147] bg-[#F7F9FC] dark:bg-[#0E1B2A] text-center">
                <Link
                  href="/super-admin/notifications"
                  onClick={() => setNotifDropdownOpen(false)}
                  className="text-xs text-[#1F5F8B] dark:text-[#D8C4A5] hover:underline font-semibold block py-1 transition-colors"
                >
                  View All System Alerts →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Super Admin User Profile Menu */}
        <div className="relative" ref={userDropdownRef}>
          <button
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            className="flex items-center gap-2.5 p-1.5 rounded-button hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-all group focus:outline-none cursor-pointer"
          >
            <Avatar.Root className="inline-flex h-8 w-8 select-none items-center justify-center overflow-hidden rounded-full bg-[#1F5F8B]/10 dark:bg-[#D8C4A5]/15 border border-[#1F5F8B]/30 dark:border-[#D8C4A5]/35 shadow-2xs">
              {currentUser?.avatarUrl ? (
                <Avatar.Image src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : null}
              <Avatar.Fallback className="text-xs font-bold text-[#1F5F8B] dark:text-[#D8C4A5] font-space-grotesk">
                {displayInitials}
              </Avatar.Fallback>
            </Avatar.Root>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-semibold text-[#07111C] dark:text-white group-hover:text-[#1F5F8B] dark:group-hover:text-[#D8C4A5] transition-colors">
                {displayName}
              </div>
              <div className="text-[10px] text-[#4A5568] dark:text-[#B8C4CF] font-space-grotesk font-medium">{displayRole}</div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#07111C] dark:group-hover:text-white transition-colors" />
          </button>

          {/* User Menu Dropdown */}
          {userDropdownOpen && (
            <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-xs rounded-dropdown bg-white dark:bg-[#0E1B2A] border border-slate-200 dark:border-[#1C3147] shadow-xl overflow-hidden z-50 text-[#07111C] dark:text-white animate-in fade-in zoom-in-95 duration-150">
              <div className="p-4 border-b border-slate-100 dark:border-[#1C3147] bg-[#F7F9FC] dark:bg-[#07111C]/70">
                <div className="text-sm font-bold text-[#07111C] dark:text-white">{displayName}</div>
                <div className="text-xs text-[#4A5568] dark:text-[#B8C4CF] truncate font-space-grotesk">{displayEmail}</div>
              </div>

              <div className="py-2 px-1 text-xs space-y-0.5">
                <Link
                  href="/admin/dashboard"
                  onClick={() => setUserDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-navigation text-[#1F5F8B] dark:text-[#D8C4A5] hover:bg-[#1F5F8B]/10 dark:hover:bg-[#D8C4A5]/10 transition-colors font-medium"
                >
                  <ShieldCheck className="w-4 h-4 text-[#1F5F8B] dark:text-[#D8C4A5]" />
                  <span>Switch to Admin Portal</span>
                </Link>

                <Link
                  href="/super-admin/settings"
                  onClick={() => setUserDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-navigation text-[#4A5568] dark:text-[#B8C4CF] hover:text-[#07111C] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors font-medium"
                >
                  <Settings className="w-4 h-4 text-[#4A5568] dark:text-[#B8C4CF]" />
                  <span>Account & System Settings</span>
                </Link>

                <Link
                  href="/super-admin/security"
                  onClick={() => setUserDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-navigation text-[#4A5568] dark:text-[#B8C4CF] hover:text-[#07111C] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors font-medium"
                >
                  <Shield className="w-4 h-4 text-[#4A5568] dark:text-[#B8C4CF]" />
                  <span>Security & Active Sessions</span>
                </Link>

                <Link
                  href="/super-admin/audit-logs"
                  onClick={() => setUserDropdownOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-navigation text-[#4A5568] dark:text-[#B8C4CF] hover:text-[#07111C] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors font-medium"
                >
                  <Activity className="w-4 h-4 text-[#4A5568] dark:text-[#B8C4CF]" />
                  <span>Master Audit Logs</span>
                </Link>
              </div>

              <div className="p-2 border-t border-slate-100 dark:border-[#1C3147] bg-[#F7F9FC] dark:bg-[#07111C]/70">
                <button
                  onClick={() => {
                    setUserDropdownOpen(false);
                    setShowLogoutModal(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-button text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors text-xs font-semibold text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out Securely</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LogoutConfirmationModal
        isOpen={showLogoutModal}
        onClose={() => {
          if (!isLoggingOut) setShowLogoutModal(false);
        }}
        onConfirm={handleLogout}
        isLoading={isLoggingOut}
        portalName="Super Admin Portal"
        userName={displayName}
        title="Sign Out of Super Admin Portal"
        description="Are you sure you want to end your administrative governance session? All elevated controls will require re-authentication."
      />
    </header>
  );
}
