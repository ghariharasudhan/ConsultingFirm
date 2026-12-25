"use client";

import { Loader2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.docx,.doc,.csv,.zip";

/** Click-or-drop file picker. Calls onFiles immediately; parent does the upload. */
export function FileDrop({ onFiles, multiple, busy, disabled, compact, label = "Drop files here or browse", className }: {
  onFiles: (files: File[]) => void; multiple?: boolean; busy?: boolean; disabled?: boolean; compact?: boolean; label?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={() => !busy && !disabled && input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !busy && !disabled && input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy && !disabled) pick(e.dataTransfer.files); }}
      className={cn(
        "flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-2",
        compact ? "px-3 py-2" : "flex-col px-4 py-6",
        over && "border-primary bg-accent/60", (busy || disabled) && "pointer-events-none opacity-60", className,
      )}
    >
      {busy ? <Loader2 className="size-5 animate-spin" /> : <UploadCloud className={compact ? "size-4" : "size-6"} />}
      <span>{busy ? "Uploading…" : label}</span>
      {!compact && <span className="text-xs">PDF, images, Office files · up to 25 MB</span>}
      <input ref={input} type="file" hidden multiple={multiple} accept={ACCEPT}
        onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
    </div>
  );
}
