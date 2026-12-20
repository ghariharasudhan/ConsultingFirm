"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Circle, FileText, History } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/shared/bits";
import { FileDrop } from "@/components/shared/file-drop";
import { api, errorMessage } from "@/lib/api";
import { fileSize, relative } from "@/lib/format";
import type { RequestDoc } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS: Record<RequestDoc["status"], { label: string; tone: "muted" | "info" | "success" | "danger" }> = {
  pending: { label: "Needed", tone: "muted" },
  received: { label: "Received", tone: "info" },
  verified: { label: "Accepted", tone: "success" },
  rejected: { label: "Please re-upload", tone: "danger" },
};

export function DocumentChecklist({ requestId, docs, editable = true }: { requestId: string; docs: RequestDoc[]; editable?: boolean }) {
  const ordered = [...docs].sort((a, b) => rank(a) - rank(b));
  return (
    <ul className="space-y-3">
      {ordered.map((d) => <DocRow key={d.id} requestId={requestId} doc={d} editable={editable} />)}
    </ul>
  );
}

function rank(d: RequestDoc) {
  return d.status === "rejected" ? 0 : d.status === "pending" && d.mandatory ? 1 : d.status === "pending" ? 3 : 2;
}

function DocRow({ requestId, doc, editable }: { requestId: string; doc: RequestDoc; editable: boolean }) {
  const qc = useQueryClient();
  const [showHistory, setShowHistory] = useState(false);
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) {
        const fd = new FormData();
        fd.append("file", f);
        await api.form(`/portal/requests/${requestId}/documents/${doc.id}/files`, fd);
      }
    },
    onSuccess: () => { toast.success(`${doc.name} uploaded`); qc.invalidateQueries(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const current = doc.files.filter((f) => f.is_current);
  const older = doc.files.filter((f) => !f.is_current);
  const s = STATUS[doc.status];
  const canUpload = editable && doc.status !== "verified";
  const Icon = doc.status === "verified" ? CheckCircle2 : doc.status === "rejected" ? AlertCircle : doc.status === "received" ? CheckCircle2 : Circle;

  return (
    <li className={cn("rounded-2xl border bg-card p-4 sm:p-5", doc.status === "rejected" && "border-[var(--tone-danger-fg)]/40")}>
      <div className="flex flex-wrap items-start gap-3">
        <Icon className={cn("mt-0.5 size-5 shrink-0",
          doc.status === "verified" && "text-[var(--tone-success-fg)]", doc.status === "received" && "text-primary",
          doc.status === "rejected" && "text-[var(--tone-danger-fg)]", doc.status === "pending" && "text-muted-foreground/50")} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{doc.name}</span>
            {!doc.mandatory && <span className="text-xs text-muted-foreground">Optional</span>}
            {doc.source === "requested" && <Chip tone="violet">Requested by our team</Chip>}
          </div>
          {doc.description && <p className="mt-0.5 text-sm text-muted-foreground">{doc.description}</p>}
          {doc.status === "rejected" && doc.review_note && (
            <p className="mt-2 rounded-lg tone-danger px-3 py-2 text-sm"><strong>What to fix:</strong> {doc.review_note}</p>
          )}
        </div>
        <Chip tone={s.tone}>{s.label}</Chip>
      </div>

      {current.length > 0 && (
        <ul className="mt-3 space-y-1.5 pl-8">
          {current.map((f) => (
            <li key={f.id} className="flex items-center gap-2 text-sm">
              <FileText className="size-4 text-muted-foreground" />
              <a href={f.url} target="_blank" rel="noreferrer" className="truncate font-medium text-primary hover:underline">{f.filename}</a>
              <span className="shrink-0 text-xs text-muted-foreground">{fileSize(f.size)} · {relative(f.uploaded_at)}</span>
            </li>
          ))}
        </ul>
      )}
      {older.length > 0 && (
        <div className="mt-2 pl-8">
          <button onClick={() => setShowHistory((v) => !v)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <History className="size-3.5" /> {showHistory ? "Hide" : "Show"} {older.length} earlier version{older.length > 1 ? "s" : ""}
          </button>
          {showHistory && (
            <ul className="mt-1 space-y-1">
              {older.map((f) => (
                <li key={f.id} className="text-xs text-muted-foreground">
                  v{f.version} · <a href={f.url} target="_blank" rel="noreferrer" className="hover:underline">{f.filename}</a> · {relative(f.uploaded_at)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {canUpload && (
        <div className="mt-3 pl-8">
          <FileDrop compact multiple={doc.cardinality === "multiple"} busy={upload.isPending} onFiles={(f) => upload.mutate(f)}
            label={current.length ? (doc.cardinality === "multiple" ? "Add more files" : "Replace file") : "Upload file"} />
        </div>
      )}
    </li>
  );
}
