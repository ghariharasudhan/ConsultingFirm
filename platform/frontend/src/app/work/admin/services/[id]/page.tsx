"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Plus, Trash2, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FormError } from "@/components/shared/auth-frame";
import { EditableTextList, type EditableTextListItem } from "@/components/shared/editable-text-list";
import { Card, ListDetail, PageShell, Row, Rows } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { unsavedItemsMessage } from "@/lib/unsaved-items";
import { cn } from "@/lib/utils";
import type { AdminCategory, AdminService, DocumentTypeRow, Fee, Team } from "@/lib/types";

type FieldRow = { label: string; kind: "text" | "choice"; options: string; required: boolean };
type DocRow = { name: string; explanation: string; required: boolean; types: { code: string; name: string }[] };
type FeeRow = { kind: Fee["kind"]; label: string; amount_min: string; amount_max: string; unit: string; note: string };
type StepRow = { id: string; name: string; checklist: EditableTextListItem[] };
type Form = {
  name: string; slug: string; category_id: string; team_id: string; summary: string; description: string;
  timeline_min_days: string; timeline_max_days: string; timeline_working_days: boolean; timeline_condition: string;
  turnaround_days: number; deployed: boolean; sort: number; uses_estimate: boolean; uses_advance: boolean; uses_review: boolean;
  uses_pre_delivery: boolean; uses_final: boolean; fields: FieldRow[]; documents: DocRow[];
  steps: StepRow[]; fees: FeeRow[]; eligibility: string; deadlines: string; details: string;
};

/** Ids only tell rows apart on this screen; they are not saved. */
let lastId = 0;
const rowId = () => `row-${++lastId}`;
const newStep = (): StepRow => ({ id: rowId(), name: "", checklist: [] });

const blank: Form = { name: "", slug: "", category_id: "", team_id: "", summary: "", description: "",
  timeline_min_days: "", timeline_max_days: "", timeline_working_days: false, timeline_condition: "", turnaround_days: 7, deployed: false, sort: 0, uses_estimate: true, uses_advance: false, uses_review: false, uses_pre_delivery: false, uses_final: false,
  fields: [], documents: [], steps: [newStep()], fees: [], eligibility: "", deadlines: "", details: "" };

const FEE_KINDS: [Fee["kind"], string][] = [["professional", "Our fee"], ["government", "Government fee"], ["late_fee", "Late fee / penalty"], ["requirement", "Capital / deposit"]];
type StatusKey = "uses_estimate" | "uses_advance" | "uses_review" | "uses_pre_delivery" | "uses_final";
const STATUS_GROUPS: [string, [StatusKey, string, string][]][] = [
  ["Approval and review", [
    ["uses_estimate", "Estimate Approval", "Finance sends the amount after the documents are checked; the customer approves it. No payment at this step."],
    ["uses_review", "Review", "A reviewer approves the work items before delivery."],
  ]],
  ["Payments", [
    ["uses_advance", "Advance Payment", "Paid by the customer before work starts."],
    ["uses_pre_delivery", "Pre-Delivery Payment", "Paid after the work is done, before the files are delivered."],
    ["uses_final", "Final Payment", "Paid after delivery."],
  ]],
];
const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
const text = (v: number | string | null) => (v === null ? "" : String(v));

function fromService(s: AdminService): Form {
  return { name: s.name, slug: s.slug, category_id: s.category_id, team_id: s.team_id, summary: s.summary, description: s.description ?? "",
    timeline_min_days: text(s.timeline.min_days), timeline_max_days: text(s.timeline.max_days), timeline_working_days: s.timeline.working_days,
    timeline_condition: s.timeline.condition ?? "", turnaround_days: s.turnaround_days, deployed: s.deployed, sort: s.sort,
    uses_estimate: s.uses_estimate, uses_advance: s.uses_advance, uses_review: s.uses_review, uses_pre_delivery: s.uses_pre_delivery, uses_final: s.uses_final,
    fields: s.fields.map((f) => ({ label: f.label, kind: f.kind, options: f.options.join("\n"), required: f.required })),
    documents: s.documents.map((d) => ({ name: d.name, explanation: d.explanation ?? "", required: d.required, types: d.types })),
    fees: s.fees.map((x) => ({ kind: x.kind, label: x.label, amount_min: text(x.amount_min), amount_max: text(x.amount_max), unit: x.unit ?? "", note: x.note ?? "" })),
    eligibility: s.eligibility.join("\n"), deadlines: s.deadlines.join("\n"), details: s.details.join("\n"),
    steps: s.steps.map((st) => ({ id: rowId(), name: st.name, checklist: st.checklist.map((text) => ({ id: rowId(), text })) })) };
}

export default function ServiceEditor() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const { data } = useQuery({ queryKey: ["admin", "service", id], queryFn: () => api.get<AdminService>(`/admin/services/${id}`), enabled: !isNew,
    gcTime: 0 }); // the form copies this once, so never start from an old copy
  if (!isNew && !data) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" />;
  return <Editor key={id} id={isNew ? null : id} initial={data ? fromService(data) : blank} />;
}

function move<T>(list: T[], i: number, d: number): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const n = [...list];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

type TabKey = "about" | "questions" | "documents" | "fees" | "info" | "steps" | "statuses";

/** One tab's content. Hidden tabs stay mounted, so their fields are still checked on save. */
function Panel({ id, active, children }: { id: TabKey; active: TabKey; children: React.ReactNode }) {
  return <div data-tab={id} hidden={id !== active}><div className="space-y-4">{children}</div></div>;
}

/** Green or red bubble beside the title. */
function PublishState({ published }: { published: boolean }) {
  return (
    <span className={cn("ml-2 inline-flex items-center gap-2 rounded-full border border-current/20 px-4 py-1.5 align-middle text-md leading-none font-semibold tracking-normal whitespace-nowrap",
      published ? "tone-success" : "tone-danger")}>
      <span className="size-3.5 rounded-full bg-current" aria-hidden />{published ? "Published" : "Not published"}
    </span>
  );
}

function Editor({ id, initial }: { id: string | null; initial: Form }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(initial);
  const [opened] = useState<Form>(initial);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("about");
  const formRef = useRef<HTMLFormElement>(null);
  const cats = useQuery({ queryKey: ["admin", "categories"], queryFn: () => api.get<AdminCategory[]>("/admin/categories") });
  const teams = useQuery({ queryKey: ["admin", "teams"], queryFn: () => api.get<Team[]>("/admin/teams") });
  const docTypes = useQuery({ queryKey: ["admin", "document-types"], queryFn: () => api.get<DocumentTypeRow[]>("/admin/document-types") });
  const setField = (i: number, patch: Partial<FieldRow>) => setF((x) => ({ ...x, fields: x.fields.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
  const setStep = (i: number, patch: Partial<Form["steps"][number]>) => setF((x) => ({ ...x, steps: x.steps.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
  const setDoc = (i: number, patch: Partial<DocRow>) => setF((x) => ({ ...x, documents: x.documents.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
  const setFee = (i: number, patch: Partial<FeeRow>) => setF((x) => ({ ...x, fees: x.fees.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const save = useAction(() => {
    const body = { ...f, slug: f.slug || null, description: f.description || null, 
      timeline_min_days: f.timeline_min_days === "" ? null : Number(f.timeline_min_days), timeline_max_days: f.timeline_max_days === "" ? null : Number(f.timeline_max_days),
      timeline_condition: f.timeline_condition || null,
      documents: f.documents.map((d) => ({ ...d, explanation: d.explanation || null, types: d.types.map((t) => t.code) })),
      fees: f.fees.map((x) => ({ ...x, amount_min: x.amount_min || null, amount_max: x.amount_max || null, unit: x.unit || null, note: x.note || null })),
      eligibility: lines(f.eligibility), deadlines: lines(f.deadlines), details: lines(f.details),
      fields: f.fields.map((x) => ({ ...x, options: x.options.split("\n").map((o) => o.trim()).filter(Boolean) })),
      steps: f.steps.map((s) => ({ name: s.name, checklist: s.checklist.map((c) => c.text) })) };
    return id ? api.put(`/admin/services/${id}`, body) : api.post("/admin/services", body);
  }, { success: "Service saved", onDone: () => router.push("/work/admin/services") });

  // Takes effect at once and leaves the other edits on the screen alone.
  const publish = useAction(async (deployed: boolean) => {
    await api.put(`/admin/services/${id}/deployed`, { deployed });
    return deployed;
  }, {
    success: (deployed) => {
      const edited = JSON.stringify({ ...f, deployed: null }) !== JSON.stringify({ ...opened, deployed: null });
      return (deployed ? "Published. Customers can request it now." : "Withdrawn. Customers no longer see it.") + (edited ? " Your other changes are not saved yet." : "");
    },
    onDone: (deployed) => set({ deployed }),
  });

  function fail(on: TabKey, message: string) {
    setTab(on);
    setError(message);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // The browser can't point at a field in a hidden tab, so open its tab first.
    const bad = formRef.current?.querySelector<HTMLInputElement>("input:invalid, select:invalid, textarea:invalid");
    if (bad) {
      const on = bad.closest<HTMLElement>("[data-tab]")?.dataset.tab as TabKey | undefined;
      if (on) flushSync(() => setTab(on));
      bad.reportValidity();
      return;
    }
    if (!f.category_id || !f.team_id) return fail("about", "Pick the category and the team.");
    if (!f.steps.length || f.steps.some((s) => !s.name.trim())) return fail("steps", "Every workflow step needs a name, and a service needs at least one step.");
    const untyped = f.documents.find((d) => !d.types.length);
    if (untyped) return fail("documents", `Choose at least one document type for “${untyped.name}”.`);
    // Text typed in a checklist box but not added would be lost.
    const unsaved = unsavedItemsMessage();
    if (unsaved) return fail("steps", unsaved);
    save.mutate();
  }

  const tabs: { id: TabKey; label: string; meta: string; count?: number }[] = [
    { id: "about", label: "About", meta: "Name, category, timeline" },
    { id: "questions", label: "Questions", meta: "Asked on the request", count: f.fields.length },
    { id: "documents", label: "Documents", meta: "Uploaded by the customer", count: f.documents.length },
    { id: "fees", label: "Fees", meta: "In rupees", count: f.fees.length },
    { id: "info", label: "More information", meta: "Eligibility, time limits" },
    { id: "steps", label: "Workflow steps", meta: "Work items and checklists", count: f.steps.length },
    { id: "statuses", label: "Statuses", meta: "Approval, payments, review", count: STATUS_GROUPS.flatMap(([, t]) => t).filter(([k]) => f[k]).length },
  ];

  return (
    <PageShell crumbs={[{ label: "Administration" }, { label: "Services", href: "/work/admin/services" }, { label: id ? f.name : "New" }]} title={id ? <>{f.name || "Service"} <PublishState published={f.deployed} /></> : "Add service"}
      subtitle={id ? "Changes apply to new requests. Requests already in progress keep the steps they started with." : "Customers don't see a new service until you publish it. Save it first, then open it to publish."}
      actions={<>
        <Button type="submit" form="service-form" disabled={save.isPending || publish.isPending}>{save.isPending && <Loader2 className="animate-spin" />} Save service</Button>
        {id && (
          <Button type="button" variant="outline" disabled={publish.isPending || save.isPending} onClick={() => publish.mutate(!f.deployed)}>
            {publish.isPending ? <Loader2 className="animate-spin" /> : f.deployed ? <EyeOff /> : <Eye />} {f.deployed ? "Withdraw service" : "Publish service"}
          </Button>
        )}
      </>}>
      <form id="service-form" ref={formRef} onSubmit={submit} noValidate>
        {error && <div className="mb-4"><FormError>{error}</FormError></div>}
        <ListDetail label="Service sections" items={tabs} selectedId={tab} onSelect={setTab}>
          <Panel id="about" active={tab}>
            <Card title="Service" subtitle="What it is called and who does the work" bodyClassName="p-0">
              <Rows>
                <Row label="Name" htmlFor="s-name" required><Input id="s-name" value={f.name} onChange={(e) => set({ name: e.target.value })} required /></Row>
                <Row label="Web address (slug)" htmlFor="s-slug" hint="Leave empty to make one from the name"><Input id="s-slug" value={f.slug} onChange={(e) => set({ slug: e.target.value })} /></Row>
                <Row label="Category" htmlFor="s-category" required>
                  <NativeSelect id="s-category" value={f.category_id} onChange={(e) => {
                    const held = cats.data?.find((c) => c.id === e.target.value)?.teams; // suggest a team only when one does the whole category
                    set({ category_id: e.target.value, team_id: held?.length === 1 ? held[0].team_id : f.team_id });
                  }}>
                    <option value="">Choose…</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </NativeSelect>
                </Row>
                <Row label="Team that does it" htmlFor="s-team" hint="Filled in when one team has the whole category. Change it as needed." required>
                  <NativeSelect id="s-team" value={f.team_id} onChange={(e) => set({ team_id: e.target.value })}>
                    <option value="">Choose…</option>{teams.data?.filter((t) => t.is_active || t.id === f.team_id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </NativeSelect>
                </Row>
                <Row label="Order in its category" htmlFor="s-sort" hint="Lower numbers show first"><Input id="s-sort" type="number" className="w-28" value={f.sort} onChange={(e) => set({ sort: Number(e.target.value) })} /></Row>
              </Rows>
            </Card>
            <Card title="Texts" subtitle="Shown with the service in the catalog" bodyClassName="p-0">
              <Rows>
                <Row label="One-line summary" htmlFor="s-summary" required><Input id="s-summary" value={f.summary} onChange={(e) => set({ summary: e.target.value })} required maxLength={400} /></Row>
                <Row label="Description" htmlFor="s-description"><Textarea id="s-description" rows={4} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Row>
              </Rows>
            </Card>
            <Card title="Timeline and SLA" bodyClassName="p-0">
              <Rows>
                <Row label="Timeline (days)" hint="Leave the first empty for “up to …”">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Input type="number" className="w-28" aria-label="Timeline from (days)" min={0} max={3650} value={f.timeline_min_days} onChange={(e) => set({ timeline_min_days: e.target.value })} />
                    to
                    <Input type="number" className="w-28" aria-label="Timeline to (days)" min={0} max={3650} value={f.timeline_max_days} onChange={(e) => set({ timeline_max_days: e.target.value })} />
                    <label className="ml-2 flex items-center gap-2"><input type="checkbox" checked={f.timeline_working_days} onChange={(e) => set({ timeline_working_days: e.target.checked })} /> Working days</label>
                  </div>
                </Row>
                <Row label="Subject to" htmlFor="s-condition" hint="When the timeline is tentative, e.g. Subject to MCA approval"><Input id="s-condition" value={f.timeline_condition} maxLength={300} onChange={(e) => set({ timeline_condition: e.target.value })} /></Row>
                <Row label="SLA (calendar days)" htmlFor="s-sla" required><Input id="s-sla" type="number" className="w-28" min={1} max={3650} value={f.turnaround_days} onChange={(e) => set({ turnaround_days: Number(e.target.value) })} required /></Row>
              </Rows>
            </Card>
          </Panel>
          <Panel id="questions" active={tab}>
            <Card title="Questions for the customer" subtitle="Asked when they request the service" bodyClassName="p-0"
              actions={<Button type="button" size="sm" variant="outline" onClick={() => set({ fields: [...f.fields, { label: "", kind: "text", options: "", required: false }] })}><Plus /> Add</Button>}>
              <Rows empty="No questions.">
                {f.fields.map((x, i) => (
                  <Row key={i} label={`Question ${i + 1}`}>
                    <div className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
                      <Input aria-label={`Question ${i + 1}`} placeholder="Question, e.g. Financial year" value={x.label} required onChange={(e) => setField(i, { label: e.target.value })} />
                      <NativeSelect aria-label="Kind of answer" value={x.kind} onChange={(e) => setField(i, { kind: e.target.value as FieldRow["kind"] })}>
                        <option value="text">Free text</option><option value="choice">Pick one</option>
                      </NativeSelect>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={x.required} onChange={(e) => setField(i, { required: e.target.checked })} /> Required</label>
                        <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => set({ fields: f.fields.filter((_, j) => j !== i) })}><Trash2 /></Button>
                      </div>
                      {x.kind === "choice" && <Textarea rows={3} className="sm:col-span-3" aria-label="Options" placeholder="One option per line" value={x.options} onChange={(e) => setField(i, { options: e.target.value })} />}
                    </div>
                  </Row>
                ))}
              </Rows>
            </Card>
          </Panel>
          <Panel id="documents" active={tab}>
            {([[true, "Required documents", "The customer picks one of the document types for each file"], [false, "Optional documents", "The customer can send the request without these"]] as const).map(([required, title, subtitle]) => (
              <Card key={title} title={title} subtitle={subtitle} bodyClassName="p-0"
                actions={<Button type="button" size="sm" variant="outline" onClick={() => set({ documents: [...f.documents, { name: "", explanation: "", required, types: [] }] })}><Plus /> Add</Button>}>
                <Rows empty="No documents.">
                  {f.documents.map((d, i) => d.required === required && (
                    <Row key={i} label={d.name || "New document"}>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Input value={d.name} required maxLength={200} aria-label="Heading" placeholder="Heading, e.g. Address proof" onChange={(e) => setDoc(i, { name: e.target.value })} />
                          <label className="flex shrink-0 items-center gap-1.5 text-sm"><input type="checkbox" checked={d.required} onChange={(e) => setDoc(i, { required: e.target.checked })} /> Required</label>
                          <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => set({ documents: f.documents.filter((_, j) => j !== i) })}><Trash2 /></Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {d.types.map((t) => (
                            <button key={t.code} type="button" title="Remove this type" onClick={() => setDoc(i, { types: d.types.filter((x) => x.code !== t.code) })}
                              className="inline-flex items-center gap-1 rounded-full tone-info px-2.5 py-0.5 text-xs font-semibold">{t.name} <X className="size-3" /></button>
                          ))}
                          <NativeSelect wrapperClassName="w-auto" aria-label={`Add a document type to ${d.name}`} value=""
                            onChange={(e) => { const t = docTypes.data?.find((x) => x.code === e.target.value); if (t) setDoc(i, { types: [...d.types, { code: t.code, name: t.name }] }); }}>
                            <option value="">+ Document type</option>
                            {docTypes.data?.filter((t) => t.is_active && !d.types.some((x) => x.code === t.code)).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                          </NativeSelect>
                        </div>
                        <Textarea rows={2} maxLength={2000} aria-label="Explanation" placeholder="Explanation: whose document, how recent, conditions" value={d.explanation} onChange={(e) => setDoc(i, { explanation: e.target.value })} />
                      </div>
                    </Row>
                  ))}
                </Rows>
              </Card>
            ))}
          </Panel>
          <Panel id="fees" active={tab}>
            <p className="px-1 text-sm text-muted-foreground">In rupees. Leave the amount empty for “on request”; fill the second amount only for a range.</p>
            {FEE_KINDS.map(([kind, title]) => (
              <Card key={kind} title={title} bodyClassName="p-0"
                actions={<Button type="button" size="sm" variant="outline" onClick={() => set({ fees: [...f.fees, { kind, label: "", amount_min: "", amount_max: "", unit: "", note: "" }] })}><Plus /> Add</Button>}>
                <Rows empty="None.">
                  {f.fees.map((x, i) => x.kind === kind && (
                    <Row key={i} label={x.label || "New fee"}>
                      <div className="space-y-2">
                        <div className="grid gap-2 sm:grid-cols-[1fr_180px_auto]">
                          <Input value={x.label} required maxLength={200} aria-label="Fee name" placeholder="e.g. Basic package" onChange={(e) => setFee(i, { label: e.target.value })} />
                          <NativeSelect aria-label="Kind of fee" value={x.kind} onChange={(e) => setFee(i, { kind: e.target.value as Fee["kind"] })}>
                            {FEE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </NativeSelect>
                          <Button type="button" size="icon-sm" variant="ghost" className="self-center" aria-label="Remove" onClick={() => set({ fees: f.fees.filter((_, j) => j !== i) })}><Trash2 /></Button>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-4">
                          <Input type="number" min={0} step="0.01" aria-label="Amount" placeholder="Amount ₹" value={x.amount_min} onChange={(e) => setFee(i, { amount_min: e.target.value })} />
                          <Input type="number" min={0} step="0.01" aria-label="Up to" placeholder="Up to ₹ (range)" value={x.amount_max} onChange={(e) => setFee(i, { amount_max: e.target.value })} />
                          <Input maxLength={60} aria-label="Unit" placeholder="Unit, e.g. per class" value={x.unit} onChange={(e) => setFee(i, { unit: e.target.value })} />
                          <Input maxLength={300} aria-label="Note" placeholder="Note" value={x.note} onChange={(e) => setFee(i, { note: e.target.value })} />
                        </div>
                      </div>
                    </Row>
                  ))}
                </Rows>
              </Card>
            ))}
          </Panel>
          <Panel id="info" active={tab}>
            <Card title="Who can apply" subtitle="Eligibility, one point per line"><Textarea rows={5} aria-label="Who can apply" value={f.eligibility} onChange={(e) => set({ eligibility: e.target.value })} /></Card>
            <Card title="Statutory time limits" subtitle="One point per line"><Textarea rows={4} aria-label="Statutory time limits" value={f.deadlines} onChange={(e) => set({ deadlines: e.target.value })} /></Card>
            <Card title="Other details" subtitle="One point per line"><Textarea rows={6} aria-label="Other details" value={f.details} onChange={(e) => set({ details: e.target.value })} /></Card>
          </Panel>
          <Panel id="steps" active={tab}>
            <Card title="Workflow steps" subtitle="Each step becomes a work item on the request, with its checklist" bodyClassName="p-0"
              actions={<Button type="button" size="sm" variant="outline" onClick={() => set({ steps: [...f.steps, newStep()] })}><Plus /> Add step</Button>}>
              <Rows>
                {f.steps.map((s, i) => (
                  <Row key={s.id} label={`Step ${i + 1}`}>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Input value={s.name} required aria-label={`Step ${i + 1}`} placeholder="e.g. Reconcile books with returns" onChange={(e) => setStep(i, { name: e.target.value })} />
                        <Button type="button" size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => set({ steps: move(f.steps, i, -1) })}><ArrowUp /></Button>
                        <Button type="button" size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === f.steps.length - 1} onClick={() => set({ steps: move(f.steps, i, 1) })}><ArrowDown /></Button>
                        <Button type="button" size="icon-sm" variant="ghost" aria-label="Remove" disabled={f.steps.length === 1} onClick={() => set({ steps: f.steps.filter((_, j) => j !== i) })}><Trash2 /></Button>
                      </div>
                      <div className="text-xs font-semibold text-muted-foreground">Checklist (optional)</div>
                      <EditableTextList addOpenByDefault items={s.checklist} addLabel="Add checklist item" draftLabel={`Step ${i + 1} checklist`} emptyLabel="No checklist items yet."
                        onAdd={(text) => setStep(i, { checklist: [...s.checklist, { id: rowId(), text }] })}
                        onUpdate={(id, text) => setStep(i, { checklist: s.checklist.map((c) => (c.id === id ? { ...c, text } : c)) })}
                        onDelete={(id) => setStep(i, { checklist: s.checklist.filter((c) => c.id !== id) })} />
                    </div>
                  </Row>
                ))}
              </Rows>
            </Card>
          </Panel>
          <Panel id="statuses" active={tab}>
            <p className="px-1 text-sm text-muted-foreground">Submitted, Work In Progress and Completed are always used. Tick the others this service needs.</p>
            {STATUS_GROUPS.map(([title, toggles]) => (
              <Card key={title} title={title} bodyClassName="p-0">
                <Rows>
                  {toggles.map(([k, label, hint]) => (
                    <Row key={k} label={label}>
                      <label className="flex items-start gap-3 text-sm">
                        <input type="checkbox" className="mt-0.5 shrink-0" aria-label={label} checked={f[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {hint}
                      </label>
                    </Row>
                  ))}
                </Rows>
              </Card>
            ))}
          </Panel>
        </ListDetail>
      </form>
    </PageShell>
  );
}
