"use client";

import { X } from "lucide-react";
import { Tag } from "@/components/shared/bits";
import { Field } from "@/components/shared/kit";
import { AcceptedTypes, TypedUpload } from "@/components/shared/typed-upload";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { fileSize } from "@/lib/format";
import type { DocType, ServiceDetail, ServiceDocument } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Draft = { answers: Record<string, string>; urgency: string; note: string; files: Record<string, { file: File; type: DocType }[]> };

export const emptyDraft = (): Draft => ({ answers: {}, urgency: "Normal", note: "", files: {} });

export const URGENCY = ["Normal", "Urgent"];

export function needsProblem(service: ServiceDetail, d: Draft): string | null {
  const missing = service.fields.find((f) => f.required && !d.answers[f.id]?.trim());
  return missing ? `Answer “${missing.label}”.` : null;
}

/** The request's own details: the service's questions, urgency, a note and the documents. `forCustomer`: staff fill it in for a customer. */
export function NeedsStep({ service, draft, onChange, forCustomer }: { service: ServiceDetail; draft: Draft; onChange: (d: Draft) => void; forCustomer?: boolean }) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const docs: Omit<ServiceDocument, "id">[] = [...service.documents,
    { name: "Other", explanation: "Anything else that helps us", required: false, types: [{ code: "OTHER", name: "Other document" }] }];
  return (
    <div className="space-y-5">
      {service.fields.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {service.fields.map((f) => (
            <Field key={f.id} label={f.label} required={f.required}>
              {f.kind === "choice" ? (
                <NativeSelect value={draft.answers[f.id] ?? ""}
                  onChange={(e) => set({ answers: { ...draft.answers, [f.id]: e.target.value } })}>
                  <option value="">Choose…</option>
                  {f.options.map((o) => <option key={o}>{o}</option>)}
                </NativeSelect>
              ) : (
                <Input value={draft.answers[f.id] ?? ""} maxLength={500}
                  onChange={(e) => set({ answers: { ...draft.answers, [f.id]: e.target.value } })} />
              )}
            </Field>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={forCustomer ? "Urgency" : "How soon do you need it?"}>
          <NativeSelect value={draft.urgency} onChange={(e) => set({ urgency: e.target.value })}>
            {URGENCY.map((u) => <option key={u}>{u}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <Field label={forCustomer ? "What the customer asked for" : "Anything we should know?"} hint={forCustomer ? "Optional. The customer sees this in the portal." : "Optional"}>
        <Textarea rows={3} maxLength={4000} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <div>
        <div className="mb-2 text-sm font-medium">Documents</div>
        <p className="mb-3 text-xs text-muted-foreground">{forCustomer ? "Add what the customer sent. To keep their email, save it as a PDF and add it under Other. The customer sees these files and can add the rest in the portal."
          : "Choose the document type, then add the file. Upload what you have now; you can add the rest later from your request."}</p>
        <ul className="space-y-2.5">
          {docs.map((d) => {
            const files = draft.files[d.name] ?? [];
            return (
              <li key={d.name} className="rounded-xl border bg-background/60 p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1 text-sm font-medium">
                    {d.name}{d.required ? "" : <span className="font-normal text-muted-foreground"> (if applicable)</span>}
                    {d.explanation && <span className="block text-xs font-normal text-muted-foreground">{d.explanation}</span>}
                    <AcceptedTypes types={d.types} name={d.name} />
                  </span>
                  <TypedUpload types={d.types} name={d.name} label="Add file"
                    onFiles={(f, type) => set({ files: { ...draft.files, [d.name]: [...files, ...f.map((file) => ({ file, type }))] } })} />
                </div>
                {files.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {files.map(({ file: f, type }, i) => (
                      <li key={i} className="flex items-center gap-2 text-sm">
                        <span className="truncate">{f.name}</span>
                        <span className="text-xs text-muted-foreground">{fileSize(f.size)}</span>
                        <Tag tone="info">{type.name}</Tag>
                        <button type="button" aria-label={`Remove ${f.name}`} className="ml-auto rounded p-1 hover:bg-muted"
                          onClick={() => set({ files: { ...draft.files, [d.name]: files.filter((_, j) => j !== i) } })}>
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function NeedsSummary({ service, draft }: { service: ServiceDetail; draft: Draft }) {
  const files = Object.entries(draft.files).flatMap(([doc, fs]) => fs.map((f) => `${doc}: ${f.file.name} (${f.type.name})`));
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <Row k="Service" v={service.name} />
      {service.fields.map((f) => <Row key={f.id} k={f.label} v={draft.answers[f.id]} />)}
      <Row k="Urgency" v={draft.urgency} />
      <Row k="Note" v={draft.note} wide />
      <Row k="Documents" v={files.length ? files.join(" · ") : "None yet"} wide />
    </dl>
  );
}

function Row({ k, v, wide }: { k: string; v?: string; wide?: boolean }) {
  return (
    <div className={cn(wide && "sm:col-span-2")}>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="font-medium break-words">{v?.trim() || "—"}</dd>
    </div>
  );
}

/** Adds the answers and the files to a request form (data JSON is added by the caller). */
export function requestPayload(service: ServiceDetail, d: Draft) {
  const answers = service.fields.filter((f) => d.answers[f.id]?.trim()).map((f) => ({ field_id: f.id, value: d.answers[f.id].trim() }));
  const pairs = Object.entries(d.files).flatMap(([doc, fs]) => fs.map((f) => [doc, f] as const));
  return { answers, urgency: d.urgency, note: d.note, files: pairs.map((p) => p[1].file), file_docs: pairs.map((p) => p[0]), file_types: pairs.map((p) => p[1].type.code) };
}

/** Numbered step header for wizards. */
export function WizardSteps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="mb-6 flex flex-wrap gap-2">
      {steps.map((s, i) => (
        <li key={s} className={cn("flex items-center gap-2 rounded-full px-3 py-1.5 text-sm",
          i === current ? "bg-primary text-primary-foreground" : i < current ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground")}>
          <span className="font-semibold tabular">{i + 1}</span> {s}
        </li>
      ))}
    </ol>
  );
}
