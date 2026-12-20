"use client";

import { useEffect } from "react";

/** Tags <html> with the active surface so portalled UI (menus, dialogs) gets its tokens. */
export function SurfaceTag({ surface }: { surface: "portal" | "work" }) {
  useEffect(() => {
    document.documentElement.dataset.surface = surface;
    if (surface === "portal") document.documentElement.classList.remove("dark");
  }, [surface]);
  return null;
}
