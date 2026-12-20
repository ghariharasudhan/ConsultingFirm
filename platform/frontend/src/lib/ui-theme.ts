/**
 * Colour themes, applied as <html data-theme="..."> (tokens in app/globals.css).
 *   teal     the default "Ink teal + Marigold" palette (no attribute)
 *   midnight the CRMpulse blue-glass palette (data-theme="crm")
 * Plain module (not "use client") so the server layout can inline THEME_BOOT_SCRIPT.
 */
export type UiTheme = "teal" | "midnight";

export const UI_THEMES: { value: UiTheme; label: string; swatch: [string, string] }[] = [
  { value: "teal", label: "Teal", swatch: ["oklch(0.47 0.085 196)", "oklch(0.8 0.15 75)"] },
  { value: "midnight", label: "Midnight", swatch: ["#052870", "#00a0e4"] },
];

export const UI_THEME_KEY = "ui-theme";

/** Applies the saved theme before first paint, so the page doesn't flash the default colours. */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${UI_THEME_KEY}")==="midnight")document.documentElement.dataset.theme="crm"}catch(e){}`;
