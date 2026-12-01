'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  BookOpen,
  PlayCircle,
  Award,
  TrendingUp,
  FileSpreadsheet,
  CreditCard,
  ShieldCheck,
  CalendarDays,
  CalendarCheck2,
  GraduationCap,
  Bell,
  User,
  ChevronDown,
  X
} from 'lucide-react';
import { cn, filterNavGroupsByPermissions } from '@newsim/utils';
import { UserAvatar, NewsimBrandMark, fetchCachedAuthMe, acquireViewportScrollLock } from '@newsim/ui';

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  unreadCount?: number;
  open?: boolean;
  setOpen?: (open: boolean) => void;
  permissions?: string[] | null;
  userRole?: string | null;
}

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string | number;
  highlight?: boolean;
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

export function Sidebar({
  mobileOpen = false,
  onMobileClose,
  unreadCount = 0,
  open: openProp,
  setOpen: setOpenProp,
  permissions: permissionsProp,
  userRole = 'TRAINEE',
}: SidebarProps) {
  const pathname = usePathname();
  const [internalOpen, setInternalOpen] = useState(false);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const toggleGroup = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const isExpanded = openProp !== undefined ? openProp : internalOpen;
  const setIsExpanded = setOpenProp !== undefined ? setOpenProp : setInternalOpen;

  // Lock body scroll when mobile drawer is open (prevents iOS rubber-band background scroll)
  React.useEffect(() => {
    if (!mobileOpen) return;
    return acquireViewportScrollLock();
  }, [mobileOpen]);

  const [userProfile, setUserProfile] = useState<{
    name?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    username?: string;
    srn?: string | null;
    avatarUrl?: string | null;
    role?: string;
    permissions?: string[];
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    const loadProfile = (force = false) => {
      fetchCachedAuthMe('/api/auth/me?portal=trainee', { force })
        .then((data) => {
          if (active && data?.success && data.user) {
            setUserProfile(data.user);
          }
        })
        .catch(() => {});
    };
    loadProfile(false);
    const onUpdated = () => loadProfile(true);
    window.addEventListener('profile-updated', onUpdated);
    window.addEventListener('newsim:permissions-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('profile-updated', onUpdated);
      window.removeEventListener('newsim:permissions-updated', onUpdated);
    };
  }, []);

  const navigation: NavGroup[] = [
    {
      group: 'COMMAND CENTER',
      items: [
        { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      ],
    },
    {
      group: 'LEARNING & TRAINING',
      items: [
        { name: 'My Courses', href: '/my-courses', icon: BookOpen },
        { name: 'Learning Player', href: '/learning', icon: PlayCircle },
        { name: 'Assessments', href: '/assessments', icon: Award },
        { name: 'Grades', href: '/grades', icon: GraduationCap },
        { name: 'Attendance', href: '/attendance', icon: CalendarCheck2 },
        { name: 'Progress', href: '/progress', icon: TrendingUp },
      ],
    },
    {
      group: 'ADMINISTRATIVE',
      items: [
        { name: 'Enrollment', href: '/enrollment', icon: FileSpreadsheet },
        { name: 'Payments', href: '/payments', icon: CreditCard },
        { name: 'Certificates', href: '/certificates', icon: ShieldCheck },
      ],
    },
    {
      group: 'SCHEDULE & SYSTEM',
      items: [
        { name: 'Schedule', href: '/schedules', icon: CalendarDays },
        {
          name: 'Notifications',
          href: '/notifications',
          icon: Bell,
          badge: unreadCount > 0 ? unreadCount : undefined,
          highlight: unreadCount > 0,
        },
        { name: 'Profile', href: '/profile', icon: User },
      ],
    },
  ];

  const effectivePermissions =
    permissionsProp !== undefined
      ? permissionsProp
      : Array.isArray(userProfile?.permissions)
        ? userProfile.permissions
        : null;
  const visibleNavigation = filterNavGroupsByPermissions(
    'TRAINEE',
    navigation,
    effectivePermissions,
    userRole || userProfile?.role || 'TRAINEE'
  );

  const renderNavContent = (expanded: boolean, isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#07111C] border-r border-white/[0.08] text-white relative overflow-hidden select-none shadow-2xl transition-colors duration-200">
      {/* Header / Brand Logo */}
      <div className={cn(
        "flex items-center justify-between px-4 border-b border-white/[0.08] bg-[#07111C] relative z-20 shrink-0 overflow-hidden backdrop-blur-md",
        isMobile ? "pt-[max(0.75rem,env(safe-area-inset-top,0.75rem))] pb-3 h-auto" : "h-16"
      )}>
        <Link href="/dashboard" className="flex items-center overflow-hidden group min-w-0">
          <NewsimBrandMark
            size="md"
            surface="on-dark"
            portalLabel="SEAFARER"
            subtitle="Trainee Portal"
            collapsed={!expanded}
          />
        </Link>

        {/* Mobile Close Button Only */}
        {isMobile && (
          <button
            onClick={onMobileClose}
            className="p-1.5 rounded-button text-[#B8C4CF] hover:text-white hover:bg-white/[0.08]"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Feed */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3.5 space-y-4">
        {visibleNavigation.map((group) => {
          const canCollapse = group.items.length > 1;
          const isGroupCollapsed = canCollapse && Boolean(collapsedGroups[group.group]);

          return (
          <div key={group.group} className="space-y-1">
            {expanded ? (
              canCollapse ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.group)}
                  aria-expanded={!isGroupCollapsed}
                  className="w-full flex items-center justify-between px-3 py-1 rounded-navigation text-[10px] font-space-grotesk font-bold tracking-[0.14em] text-[#D8C4A5]/85 uppercase mb-0.5 whitespace-nowrap hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  <span>{group.group}</span>
                  <ChevronDown
                    className={cn(
                      'w-3.5 h-3.5 transition-transform duration-200',
                      isGroupCollapsed && '-rotate-90'
                    )}
                  />
                </button>
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="px-3 text-[10px] font-space-grotesk font-bold tracking-[0.14em] text-[#D8C4A5]/85 uppercase mb-1 whitespace-nowrap"
                >
                  {group.group}
                </motion.div>
              )
            ) : (
              <div className="h-[1px] bg-white/[0.08] my-2 mx-1" />
            )}

            {(!expanded || !isGroupCollapsed) && (
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => isMobile && onMobileClose?.()}
                    onMouseEnter={() => setHoveredItem(item.name)}
                    onMouseLeave={() => setHoveredItem(null)}
                    className={cn(
                      'group relative flex items-center gap-3 px-3 py-2 rounded-navigation text-xs font-semibold transition-all duration-200 outline-none',
                      isActive
                        ? 'bg-[#D8C4A5]/14 text-[#D8C4A5] border border-[#D8C4A5]/30 shadow-xs font-bold'
                        : 'text-[#B8C4CF] hover:text-white hover:bg-white/[0.06]'
                    )}
                  >
                    <Icon
                      className={cn(
                        "w-5 h-5 shrink-0 transition-colors",
                        isActive
                          ? "text-[#D8C4A5]"
                          : "text-[#7C92A8] group-hover:text-white"
                      )}
                    />

                    {expanded && (
                      <motion.span
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="truncate font-sans flex-1"
                      >
                        {item.name}
                      </motion.span>
                    )}

                    {/* Badge / Pill */}
                    {expanded && item.badge && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className={cn(
                          'px-2 py-0.5 rounded-badge text-[10px] font-space-grotesk font-bold shrink-0',
                          isActive
                            ? 'bg-[#D8C4A5] text-[#07111C]'
                            : 'bg-white/10 text-white border border-white/15'
                        )}
                      >
                        {item.badge}
                      </motion.span>
                    )}

                    {/* Tooltip on Collapsed Desktop View when hovered */}
                    {!expanded && !isMobile && hoveredItem === item.name && (
                      <div className="absolute left-full ml-3 px-3 py-1.5 rounded-tooltip bg-[#07111C] text-white text-xs font-sans whitespace-nowrap shadow-lg z-50 pointer-events-none border border-[#D8C4A5]/25 animate-in fade-in zoom-in-95 duration-150">
                        <div className="font-bold flex items-center gap-1.5">
                          <span>{item.name}</span>
                          {item.badge && (
                            <span className="px-1.5 py-0.5 rounded-badge bg-[#D8C4A5] text-[10px] text-[#07111C] font-space-grotesk font-bold">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
            )}
          </div>
          );
        })}
      </div>

      {/* Footer Profile */}
      <div className={cn("p-3 border-t border-white/[0.08] bg-[#07111C] shrink-0", isMobile && "pb-[max(1.5rem,env(safe-area-inset-bottom,1.5rem))]")}>
        <div className="p-2 rounded-panel bg-[#0E1B2A] border border-white/[0.08] flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full overflow-hidden bg-[#D8C4A5]/15 border border-[#D8C4A5]/35 flex items-center justify-center text-[#D8C4A5] font-bold text-xs shadow-xs shrink-0 font-space-grotesk">
              {userProfile?.avatarUrl ? (
                <img src={userProfile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : userProfile?.firstName
                ? `${userProfile.firstName[0]}${userProfile.lastName ? userProfile.lastName[0] : ''}`.toUpperCase()
                : 'TR'}
            </div>
            {expanded && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="truncate"
              >
                <div className="text-xs font-bold text-white truncate">
                  {userProfile?.firstName
                    ? `${userProfile.firstName} ${userProfile.lastName || ''}`.trim()
                    : (userProfile?.name || 'Trainee User')}
                </div>
                <div className="text-[10px] text-[#D8C4A5] font-space-grotesk font-semibold truncate">
                  {userProfile?.srn ? `ID: ${userProfile.srn}` : 'ID: SRN NOT SET'}
                </div>
              </motion.div>
            )}
          </div>
          {expanded && (
            <span className="w-2.5 h-2.5 rounded-full bg-[#D8C4A5] shadow-[0_0_8px_rgba(216,196,165,0.65)] shrink-0" title="Trainee Active" />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Expandable Animated Sidebar on Hover */}
      <motion.aside
        animate={{
          width: isExpanded ? '280px' : '72px',
        }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        onMouseEnter={() => setIsExpanded(true)}
        onMouseLeave={() => setIsExpanded(false)}
        className={cn(
          'fixed top-0 bottom-0 left-0 z-40 hidden lg:flex flex-col bg-[#07111C] border-r border-white/[0.08] select-none overflow-hidden shadow-2xl transition-colors duration-200'
        )}
      >
        {renderNavContent(isExpanded, false)}
      </motion.aside>

      {/* Mobile Drawer Backdrop & Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <div data-sidebar-drawer="true" className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onMobileClose}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="fixed top-0 bottom-0 left-0 h-[100dvh] w-72 max-w-[85vw] shadow-2xl z-50"
            >
              {renderNavContent(true, true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
