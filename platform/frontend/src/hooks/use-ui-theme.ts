"use client";

import { useCallback, useSyncExternalStore } from "react";
import { UI_THEME_KEY, type UiTheme } from "@/lib/ui-theme";

const listeners = new Set<() => void>();

function read(): UiTheme {
  return document.documentElement.dataset.theme === "crm" ? "midnight" : "teal";
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** Current colour theme and a setter; stored per browser (see lib/ui-theme.ts). */
export function useUiTheme() {
  const theme = useSyncExternalStore(subscribe, read, (): UiTheme => "midnight");
  const setTheme = useCallback((t: UiTheme) => {
    if (t === "midnight") document.documentElement.dataset.theme = "crm";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem(UI_THEME_KEY, t); } catch { /* private mode: lasts for this page only */ }
    listeners.forEach((l) => l());
  }, []);
  return { theme, setTheme };
}
