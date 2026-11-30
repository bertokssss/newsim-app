'use client';
import React from 'react';
import { cn } from '@newsim/utils';

export interface NeuralButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
}

export const NeuralButton = React.forwardRef<HTMLButtonElement, NeuralButtonProps>(
  ({ className, children, isLoading, disabled, ...props }, ref) => {
    return (
      <div className="relative mt-8 w-full group">
        <button
          ref={ref}
          className={cn(
            "relative z-10 w-full bg-[#07111C] hover:bg-[#1F5F8B] text-white border border-[#D8C4A5]/30 hover:border-[#D8C4A5]/60 rounded-button py-3.5 px-8 text-[13px] font-sora font-semibold uppercase tracking-[1.5px] cursor-pointer transition-all duration-300 hover:tracking-[2.5px] shadow-[0_6px_20px_rgba(7,17,28,0.22)] hover:shadow-[0_10px_28px_rgba(31,95,139,0.28)] flex justify-center items-center",
            (disabled || isLoading) && "opacity-80 cursor-not-allowed hover:shadow-none hover:tracking-[2px]",
            className
          )}
          disabled={disabled || isLoading}
          {...props}
        >
          {isLoading ? (
            <div className="flex items-center gap-2">
              <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full" />
              <span>PROCESSING...</span>
            </div>
          ) : (
            children
          )}
        </button>
      </div>
    );
  }
);
NeuralButton.displayName = 'NeuralButton';
