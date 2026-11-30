import type { HTMLAttributes, ReactNode } from "react";

export interface ScrollAreaProps extends HTMLAttributes<HTMLDivElement> {
  maxHeightClass?: string;
  children: ReactNode;
}

/**
 * Reusable custom-styled ScrollArea container (`.custom-scroll-area`) with thin,
 * translucent glass scrollbars on both WebKit (Chrome/Edge/Safari) and Firefox.
 */
export function ScrollArea({
  maxHeightClass = "max-h-80",
  className,
  children,
  ...props
}: ScrollAreaProps) {
  return (
    <div
      className={["custom-scroll-area overflow-y-auto pr-1.5", maxHeightClass, className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}
