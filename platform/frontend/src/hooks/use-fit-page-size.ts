"use client";

import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
};

// Card padding, the header row, the page bar and a margin of about a row.
const GRID_CHROME = 260;

/** Rows per page so a table and its page bar fit the window together (CRM rule): paged lists don't also scroll. */
export function useFitPageSize(rowHeight: number, extra = 0): number {
  const height = useSyncExternalStore(subscribe, () => window.innerHeight, () => 900);
  return Math.min(100, Math.max(5, Math.floor((height - GRID_CHROME - extra) / rowHeight)));
}
