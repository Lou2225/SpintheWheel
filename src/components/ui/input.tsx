"use client";

import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, Ref } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  icon?: LucideIcon;
  prefixNode?: ReactNode;
  suffixNode?: ReactNode;
  shape?: "rounded" | "pill";
  inputSize?: "sm" | "md";
  ref?: Ref<HTMLInputElement>;
}

/**
 * Reusable Frosted Glass Input primitive with unified sizing (`rounded-xl` or `rounded-full`),
 * leading icon / prefix (`₱`), trailing suffix (`%`), error ring, and hidden native number spinners.
 */
export function Input({
  className,
  hasError = false,
  icon: Icon,
  prefixNode,
  suffixNode,
  shape = "rounded",
  inputSize = "md",
  ref,
  ...props
}: InputProps) {
  const heightClass = inputSize === "sm" ? "h-9" : "h-10";
  const radiusClass = shape === "pill" ? "rounded-full" : "rounded-xl";
  const leftPad = prefixNode ? "pl-8.5" : Icon ? "pl-8" : shape === "pill" ? "pl-4" : "pl-3";
  const rightPad = suffixNode ? "pr-8" : "pr-3";

  return (
    <div className="relative w-full min-w-0">
      {Icon && (
        <Icon
          className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/50"
          aria-hidden="true"
        />
      )}
      {!Icon && prefixNode && (
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono-tech text-xs font-bold text-[#fbcfe8]">
          {prefixNode}
        </span>
      )}
      <input
        ref={ref}
        className={cn(
          "w-full min-w-0 border text-xs font-medium transition-colors duration-150 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50",
          heightClass,
          radiusClass,
          leftPad,
          rightPad,
          hasError
            ? "border-rose-500/90 bg-rose-950/30 text-rose-100 placeholder:text-rose-300/45 focus:border-rose-400"
            : "border-white/18 bg-black/40 text-white placeholder:text-white/45 focus:border-[#fbcfe8] hover:border-white/30",
          className,
        )}
        {...props}
      />
      {suffixNode && (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono-tech text-xs font-bold text-white/60">
          {suffixNode}
        </span>
      )}
    </div>
  );
}
