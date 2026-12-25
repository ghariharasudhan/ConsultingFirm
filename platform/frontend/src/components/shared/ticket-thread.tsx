"use client";

import { Loader2, Paperclip, Send, X } from "lucide-react";
import { useRef, useState } from "react";
import { FileLink } from "@/components/shared/bits";
import { ACCEPT } from "@/components/shared/file-drop";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { dateTime } from "@/lib/format";
import type { TicketMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A ticket as a chat. `mine` decides which side a message sits on. */
export function TicketThread({ messages, mine, onSend, busy, hint, canReply = true, allowEmptyWithFile }: {
  messages: TicketMessage[]; mine: (m: TicketMessage) => boolean; onSend?: (body: string, file: File | null) => Promise<unknown>;
  busy?: boolean; hint?: string; canReply?: boolean; allowEmptyWithFile?: boolean;
}) {
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const ready = body.trim() || (allowEmptyWithFile && file);
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2.5">
        {messages.map((m) => (
          <li key={m.id} className={cn("max-w-[85%] rounded-2xl border px-3.5 py-2.5", mine(m) ? "self-end tone-info border-transparent" : "self-start bg-card")}>
            <div className="mb-0.5 flex items-baseline gap-2 text-xs">
              <span className="font-semibold text-foreground">{m.author}</span>
              <span className="text-muted-foreground">{dateTime(m.created_at)}</span>
            </div>
            {m.body && <p className="text-sm whitespace-pre-line text-foreground">{m.body}</p>}
            {m.file && <FileLink file={m.file} className="mt-1" />}
          </li>
        ))}
      </ol>
      {canReply && onSend && (
        <form className="space-y-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          await onSend(body.trim(), file);
          setBody("");
          setFile(null);
        }}>
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a reply" maxLength={4000} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
              <Paperclip /> {file ? "Change file" : "Attach"}
            </Button>
            {file && <span className="flex items-center gap-1 text-xs">{file.name}
              <button type="button" aria-label="Remove file" onClick={() => setFile(null)}><X className="size-3" /></button></span>}
            <input ref={input} type="file" hidden accept={ACCEPT} onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            <Button type="submit" size="sm" className="ml-auto" disabled={busy || !ready}>
              {busy ? <Loader2 className="animate-spin" /> : <Send />} Send
            </Button>
          </div>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </form>
      )}
    </div>
  );
}
