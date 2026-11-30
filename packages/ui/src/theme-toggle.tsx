"use client"

import { Moon, Sun } from "lucide-react"
import { cn } from "@newsim/utils"
import { useTheme } from "./theme-provider"
import { useState, useEffect } from "react"

interface ThemeToggleProps {
  className?: string
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted) {
    return <div className="w-14 h-7 opacity-0" />
  }

  const isDark = resolvedTheme === "dark"

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "relative inline-flex h-7 w-14 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5F8B] dark:focus-visible:ring-[#D8C4A5] focus-visible:ring-offset-2",
        isDark
          ? "bg-[#07111C] border border-white/15 hover:border-[#D8C4A5]/50 shadow-inner"
          : "bg-[#EEF3F8] border border-[#07111C]/15 hover:border-[#1F5F8B]/40 shadow-xs",
        className
      )}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      <span
        className={cn(
          "pointer-events-none flex h-6 w-6 items-center justify-center rounded-full shadow-md transition-transform duration-300 ease-out",
          isDark
            ? "translate-x-7 bg-[#0E1B2A] text-[#D8C4A5]"
            : "translate-x-0 bg-white text-[#1F5F8B]"
        )}
      >
        {isDark ? (
          <Moon className="h-3.5 w-3.5 transition-transform duration-300" strokeWidth={2} />
        ) : (
          <Sun className="h-3.5 w-3.5 transition-transform duration-300" strokeWidth={2} />
        )}
      </span>

      <span className="absolute inset-0 flex items-center justify-between px-1.5 pointer-events-none select-none">
        <Sun
          className={cn(
            "h-3 w-3 transition-opacity duration-200",
            isDark ? "opacity-30 text-slate-400" : "opacity-0"
          )}
        />
        <Moon
          className={cn(
            "h-3 w-3 transition-opacity duration-200",
            isDark ? "opacity-0" : "opacity-35 text-[#07111C]"
          )}
        />
      </span>
    </button>
  )
}
