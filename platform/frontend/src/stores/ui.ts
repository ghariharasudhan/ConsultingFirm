"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Workspace layout choices, remembered per browser. */
export const useUi = create<{ sidebarCollapsed: boolean; toggleSidebar: () => void }>()(
  persist(
    (set) => ({ sidebarCollapsed: false, toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })) }),
    { name: "work-ui" },
  ),
);
