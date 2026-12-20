"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { DocumentChecklist } from "@/components/portal/document-checklist";
import { ServiceIcon } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api";
import { financialYears } from "@/lib/format";
import type { CustomerRequestDetail, ServiceDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = ["Details", "Documents", "Review & submit"];

function Wizard() {
  const { slug } = useParams<{ slug: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const draftId = params.get("draft");
  const [step, setStep] = useState(draftId ? 1 : 0);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ financial_year: "", period: "", description: "", priority: "normal" });

  const { data: service } = useQuery({ queryKey: ["catalog", "service", slug], queryFn: () => api.get<ServiceDetail>(`/catalog/services/${slug}`) });
  const { data: draft } = useQuery({
    queryKey: ["portal", "request", draftId],
    queryFn: () => api.get<CustomerRequestDetail>(`/portal/requests/${draftId}`),
    enabled: !!draftId,
  });

  // Load the saved draft into the form once (adjusting state during render, not in an effect).
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (draft && loadedFor !== draft.id) {
    setLoadedFor(draft.id);
    setForm({ financial_year: draft.financial_year ?? "", period: draft.period ?? "", description: draft.description ?? "", priority: draft.priority });
  }
  useEffect(() => {
    if (draft && draft.raw_status !== "draft") router.replace(`/portal/requests/${draft.id}`);
  }, [draft, router]);

  if (!service) return <Skeleton className="h-96 rounded-2xl" />;
  const missing = draft?.documents.filter((d) => d.mandatory && d.status === "pending") ?? [];

  async function saveDetails() {
    if (service!.needs_financial_year && !form.financial_year) return toast.error("Please choose the financial year.");
    setBusy(true);
    try {
      const body = { ...form, financial_year: form.financial_year || null, period: form.period || null, description: form.description || null };
      if (draftId) {
        await api.patch(`/portal/requests/${draftId}`, body);
      } else {
        const r = await api.post<{ id: string }>("/portal/requests", { service_id: service!.id, ...body });
        router.replace(`/portal/services/${slug}/request?draft=${r.id}`);
      }
      setStep(1);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    try {
      await api.post(`/portal/requests/${draftId}/submit`);
      toast.success("Request submitted. We'll be in touch shortly.");
      router.push(`/portal/requests/${draftId}`);
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/portal/services/${slug}`} className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {service.name}
      </Link>
      <div className="mb-8 flex items-center gap-4">
        <span className="grid size-12 place-items-center rounded-xl bg-secondary text-primary"><ServiceIcon name={service.icon} className="size-6" /></span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Request {service.name}</h1>
          {draft && <p className="text-sm text-muted-foreground">Draft {draft.number} · saved automatically</p>}
        </div>
      </div>

      <ol className="mb-8 flex items-center gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <button disabled={i > 0 && !draftId} onClick={() => setStep(i)}
              className={cn("flex items-center gap-2 text-sm font-medium", i === step ? "text-foreground" : "text-muted-foreground")}
              aria-current={i === step ? "step" : undefined}>
              <span className={cn("grid size-7 place-items-center rounded-full border text-xs",
                i < step && "border-primary bg-primary text-primary-foreground", i === step && "border-primary text-primary")}>
                {i < step ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="hidden sm:inline">{s}</span>
            </button>
            {i < STEPS.length - 1 && <span className={cn("h-px flex-1", i < step ? "bg-primary" : "bg-border")} />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section className="space-y-6 rounded-3xl border bg-card p-6 sm:p-8">
          {service.needs_financial_year && (
            <div className="space-y-2">
              <Label>Financial year</Label>
              <Select value={form.financial_year} onValueChange={(v) => setForm({ ...form, financial_year: v })}>
                <SelectTrigger className="h-11 w-full sm:w-60"><SelectValue placeholder="Choose year" /></SelectTrigger>
                <SelectContent>{financialYears(5).map((y) => <SelectItem key={y} value={y}>FY {y}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="period">Period <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input id="period" className="h-11" placeholder="e.g. October 2026, or Q2" value={form.period}
              onChange={(e) => setForm({ ...form, period: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="desc">Anything we should know?</Label>
            <Textarea id="desc" rows={4} placeholder="Tell us about your situation, deadlines or questions."
              value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>How urgent is this?</Label>
            <div className="grid grid-cols-2 gap-3 sm:w-96">
              {([["normal", "Standard", `About ${service.turnaround_days} days`], ["urgent", "Urgent", "We'll prioritise it"]] as const).map(([v, l, h]) => (
                <button key={v} type="button" onClick={() => setForm({ ...form, priority: v })}
                  className={cn("rounded-xl border p-3 text-left transition", form.priority === v ? "border-primary bg-secondary ring-1 ring-primary" : "hover:border-primary/40")}>
                  <span className="block text-sm font-medium">{l}</span><span className="text-xs text-muted-foreground">{h}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end">
            <Button className="h-11 rounded-xl px-6" onClick={saveDetails} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <>Continue <ArrowRight /></>}
            </Button>
          </div>
        </section>
      )}

      {step === 1 && draft && (
        <section>
          <p className="mb-4 text-muted-foreground">Upload clear scans or photos. You can add more later if we need anything else.</p>
          <DocumentChecklist requestId={draft.id} docs={draft.documents} />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" onClick={() => setStep(0)}><ArrowLeft /> Back</Button>
            <div className="flex items-center gap-3">
              {missing.length > 0 && <span className="text-sm text-muted-foreground">{missing.length} required document{missing.length > 1 ? "s" : ""} left</span>}
              <Button className="h-11 rounded-xl px-6" onClick={() => setStep(2)}>Review <ArrowRight /></Button>
            </div>
          </div>
        </section>
      )}

      {step === 2 && draft && (
        <section className="space-y-6 rounded-3xl border bg-card p-6 sm:p-8">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Item k="Service" v={service.name} />
            <Item k="For" v={draft.organisation} />
            {draft.financial_year && <Item k="Financial year" v={`FY ${draft.financial_year}`} />}
            {draft.period && <Item k="Period" v={draft.period} />}
            <Item k="Priority" v={draft.priority === "urgent" ? "Urgent" : "Standard"} />
            <Item k="Fee" v={service.fee_text ?? "On request"} />
          </dl>
          {draft.description && <Item k="Notes" v={draft.description} />}
          <div>
            <div className="text-sm text-muted-foreground">Documents</div>
            <div className="mt-1 font-medium">
              {draft.documents.filter((d) => d.files.length).length} of {draft.documents.length} uploaded
            </div>
            {missing.length > 0 && (
              <p className="mt-2 rounded-lg tone-action px-3 py-2 text-sm">
                Still needed: {missing.map((d) => d.name).join(", ")}.{" "}
                <button className="font-semibold underline" onClick={() => setStep(1)}>Upload now</button>
              </p>
            )}
          </div>
          <div className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
            {service.requires_estimate
              ? "After you submit, an expert reviews your requirement and sends an estimate for your approval. Work starts once you approve."
              : service.payment_stage === "advance"
                ? "After you submit, we'll send an invoice. Work starts as soon as payment is received."
                : "After you submit, an expert is assigned and starts work. We'll invoice you as the work completes."}
          </div>
          <div className="flex items-center justify-between">
            <Button variant="ghost" onClick={() => setStep(1)}><ArrowLeft /> Back</Button>
            <Button className="h-12 rounded-xl px-8 text-base" onClick={submit} disabled={busy || missing.length > 0}>
              {busy ? <Loader2 className="animate-spin" /> : "Submit request"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-sm text-muted-foreground">{k}</dt><dd className="mt-0.5 font-medium whitespace-pre-line">{v}</dd></div>;
}

export default function NewRequestPage() {
  return <Suspense><Wizard /></Suspense>;
}
