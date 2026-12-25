"use client";

import { useState } from "react";
import { FileDrop } from "@/components/shared/file-drop";
import { NativeSelect } from "@/components/ui/native-select";
import type { DocType } from "@/lib/types";

/** Pick the document type, then the file. With one accepted type there is nothing to choose. */
export function TypedUpload({ types, name, label, busy, onFiles }: {
  types: DocType[]; name: string; label: string; busy?: boolean; onFiles: (files: File[], type: DocType) => void;
}) {
  const [code, setCode] = useState(types.length === 1 ? types[0].code : "");
  const type = types.find((t) => t.code === code);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {types.length > 1 && (
        <NativeSelect aria-label={`Document type for ${name}`} value={code} onChange={(e) => setCode(e.target.value)} wrapperClassName="w-56">
          <option value="">Choose document type…</option>
          {types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
        </NativeSelect>
      )}
      <FileDrop compact multiple busy={busy} disabled={!type} label={label} className="w-auto" onFiles={(f) => type && onFiles(f, type)} />
    </div>
  );
}

/** "Aadhaar card, Voter ID, Utility bill": hidden when the heading already says it. */
export function AcceptedTypes({ types, name }: { types: DocType[]; name: string }) {
  if (types.length === 1 && (types[0].name === name || types[0].code === "OTHER")) return null;
  return <span className="block text-xs font-normal text-muted-foreground"><b className="font-medium">Document type:</b> {types.map((t) => t.name).join(", ")}</span>;
}
