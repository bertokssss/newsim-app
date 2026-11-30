import React from 'react';
import { cn } from '@newsim/utils';

export interface NewsimBrandMarkProps {
  /** Text rendered in the small portal/environment pill under or beside the wordmark */
  portalLabel?: string;
  /** Optional organization subtitle (e.g., "Maritime Training LMS") */
  subtitle?: string;
  /** When true, displays only the crest emblem (e.g. collapsed desktop sidebar) */
  collapsed?: boolean;
  /** Surface context to guarantee accessible contrast */
  surface?: 'adaptive' | 'on-dark' | 'on-light';
  /** Visual size preset */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Unified NEWSIM brand crest & wordmark matching the official NEWSIM landing page
 * (`#07111C` deep navy crest, `#D8C4A5` champagne gold emblem, `#1F5F8B` ocean steel blue).
 */
export function NewsimBrandMark({
  portalLabel,
  subtitle,
  collapsed = false,
  surface = 'adaptive',
  size = 'md',
  className,
}: NewsimBrandMarkProps) {
  const boxSize =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const svgSize = size === 'sm' ? 18 : size === 'lg' ? 24 : 20;
  const wordmarkSize =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-[17px]';

  const newColor =
    surface === 'on-dark'
      ? 'text-white'
      : surface === 'on-light'
      ? 'text-[#07111C]'
      : 'text-[#07111C] dark:text-white';

  const simColor =
    surface === 'on-dark'
      ? 'text-[#D8C4A5]'
      : surface === 'on-light'
      ? 'text-[#1F5F8B]'
      : 'text-[#1F5F8B] dark:text-[#D8C4A5]';

  const subtitleColor =
    surface === 'on-dark'
      ? 'text-[#B8C4CF]'
      : surface === 'on-light'
      ? 'text-[#4A5568]'
      : 'text-[#4A5568] dark:text-[#B8C4CF]';

  const badgeStyles =
    surface === 'on-dark'
      ? 'bg-white/[0.06] text-[#D8C4A5] border-[#D8C4A5]/30'
      : surface === 'on-light'
      ? 'bg-[#1F5F8B]/10 text-[#1F5F8B] border-[#1F5F8B]/25'
      : 'bg-[#1F5F8B]/10 text-[#1F5F8B] border-[#1F5F8B]/25 dark:bg-white/[0.06] dark:text-[#D8C4A5] dark:border-[#D8C4A5]/30';

  return (
    <div className={cn('inline-flex items-center gap-2.5 min-w-0 select-none', className)}>
      {/* Official Landing Page Triangular Maritime Crest */}
      <div
        className={cn(
          'shrink-0 rounded-[4px] bg-[#07111C] border border-[#D8C4A5]/35 flex items-center justify-center shadow-sm',
          boxSize
        )}
        aria-hidden="true"
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 2L2 22h20L12 2z"
            stroke="#D8C4A5"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12 10l-4 8h8l-4-8z" fill="#D8C4A5" />
        </svg>
      </div>

      {!collapsed && (
        <div className="flex flex-col min-w-0 leading-none">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={cn(
                'font-sora font-bold tracking-[0.06em] uppercase whitespace-nowrap',
                wordmarkSize
              )}
            >
              <span className={newColor}>NEW</span>
              <span className={simColor}>SIM</span>
            </span>
            {portalLabel && (
              <span
                className={cn(
                  'inline-flex items-center px-1.5 py-0.5 rounded-[3px] border text-[9px] font-space-grotesk font-semibold uppercase tracking-[0.12em] whitespace-nowrap',
                  badgeStyles
                )}
              >
                {portalLabel}
              </span>
            )}
          </div>
          {subtitle && (
            <span
              className={cn(
                'text-[10px] font-inter font-medium tracking-[0.04em] mt-1 truncate',
                subtitleColor
              )}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
