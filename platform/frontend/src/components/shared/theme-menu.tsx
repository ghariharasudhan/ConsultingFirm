"use client";

import { Palette } from "lucide-react";
import {
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { useUiTheme } from "@/hooks/use-ui-theme";
import { UI_THEMES, type UiTheme } from "@/lib/ui-theme";

/** "Theme" submenu for an account dropdown: Teal (default) or Midnight (CRM palette). */
export function ThemeSubmenu() {
  const { theme, setTheme } = useUiTheme();
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger><Palette /> Theme</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as UiTheme)}>
          {UI_THEMES.map((t) => (
            <DropdownMenuRadioItem key={t.value} value={t.value} onSelect={(e) => e.preventDefault()}>
              <span className="flex -space-x-1" aria-hidden>
                {t.swatch.map((c) => <span key={c} className="size-3 rounded-full ring-1 ring-background" style={{ background: c }} />)}
              </span>
              {t.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
