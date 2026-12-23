import type { ReactNode } from "react";

/**
 * Row of page-level actions. Pages no longer repeat their own name, so this
 * only carries the buttons and filters that belong to the screen.
 */
export function PageToolbar({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>;
}
