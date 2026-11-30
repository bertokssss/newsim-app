'use client';
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@newsim/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-badge border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1F5F8B] focus:ring-offset-2 font-space-grotesk",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#1F5F8B] text-white dark:bg-[#5FA8D3]/20 dark:text-[#5FA8D3] dark:border-[#5FA8D3]/30 shadow-xs",
        accent:
          "border-[#D8C4A5]/60 bg-[#D8C4A5]/20 text-[#6E5631] dark:text-[#D8C4A5]",
        secondary:
          "border-transparent bg-[var(--color-muted-surface)] text-[var(--color-text-secondary)]",
        destructive:
          "border-rose-500/30 bg-rose-500/12 text-rose-600 dark:text-rose-400",
        outline:
          "text-[var(--color-text-primary)] border-[var(--color-border)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
