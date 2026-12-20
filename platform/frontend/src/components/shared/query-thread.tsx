"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Paperclip, Send, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/shared/bits";
import { ACCEPT } from "@/components/shared/file-drop";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api";
import { date, dateTime } from "@/lib/format";
import type { QueryThread as QT } from "@/lib/types";
import { cn } from "@/lib/utils";

/** One query conversation. `side` decides whose messages sit on the right. */
export function QueryThread({ q, replyPath, side, compact, extra }: {
  q: QT; replyPath: string; side: "customer" | "staff"; compact?: boolean; extra?: React.ReactNode;
}) {
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const reply = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("body", body);
      files.forEach((f) => fd.append("files", f));
      return api.form(replyPath, fd);
    },
    onSuccess: () => { setBody(""); setFiles([]); toast.success("Reply sent"); qc.invalidateQueries(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const closed = q.status === "closed";
  const tone = q.status === "open" ? "action" : q.status === "responded" ? "info" : "muted";
  const statusText = side === "customer"
    ? { open: "Awaiting your reply", responded: "Reply sent", closed: "Resolved" }[q.status]
    : { open: "Awaiting customer", responded: "Customer replied", closed: "Closed" }[q.status];

  return (
    <div className={cn("rounded-xl border bg-card", compact ? "p-3" : "p-4 sm:p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs text-muted-foreground">{q.number} · {date(q.created_at)}{q.due_date && !closed ? ` · reply by ${date(q.due_date)}` : ""}</div>
          <div className="font-semibold">{q.subject}</div>
        </div>
        <div className="flex items-center gap-2"><Chip tone={tone}>{statusText}</Chip>{extra}</div>
      </div>
      <div className="mt-3 space-y-3">
        {q.messages.map((m) => {
          const mine = (side === "customer") === m.from_customer;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm", mine ? "bg-primary text-primary-foreground" : "bg-muted")}>
                <div className={cn("mb-0.5 text-[11px]", mine ? "text-primary-foreground/75" : "text-muted-foreground")}>
                  {side === "customer" && !m.from_customer ? "Our team" : m.author} · {dateTime(m.created_at)}
                </div>
                {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                {m.attachments.map((a) => (
                  <a key={a.id} href={a.url} target="_blank" rel="noreferrer"
                    className={cn("mt-1.5 flex items-center gap-1.5 text-xs underline", mine ? "text-primary-foreground" : "text-primary")}>
                    <Paperclip className="size-3.5" /> {a.filename}
                  </a>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {!closed && (
        <div className="mt-4 space-y-2">
          <Textarea rows={compact ? 2 : 3} value={body} onChange={(e) => setBody(e.target.value)}
            placeholder={side === "customer" ? "Write your reply…" : "Follow up with the customer…"}
            onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && (body.trim() || files.length)) reply.mutate(); }} />
          {files.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {files.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">
                  {f.name}<button aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="size-3" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between">
            <Button variant="ghost" size="sm" onClick={() => input.current?.click()}><Paperclip /> Attach</Button>
            <input ref={input} type="file" multiple hidden accept={ACCEPT}
              onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
            <Button size={compact ? "sm" : "default"} onClick={() => reply.mutate()} disabled={reply.isPending || (!body.trim() && !files.length)}>
              {reply.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
