"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/shared/auth-frame";
import { Card, PageShell } from "@/components/shared/kit";
import {
  type Draft, emptyDraft, NeedsStep, NeedsSummary, needsProblem, requestPayload, WizardSteps,
} from "@/components/shared/request-form";
import { Fees, Lines } from "@/components/shared/service-facts";
import { AcceptedTypes } from "@/components/shared/typed-upload";
import { Button } from "@/components/ui/button";
import { api, errorMessage, formData } from "@/lib/api";
import { timelineDays } from "@/lib/format";
import type { ServiceDetail } from "@/lib/types";

export default function PortalService() {
  const { slug } = useParams<{ slug: string }>();
  const { data: s, isError } = useQuery({ queryKey: ["public-service", slug],
    queryFn: () => api.get<ServiceDetail>(`/public/catalog/services/${encodeURIComponent(slug)}`) });
  const [step, setStep] = useState(-1);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; number: string } | null>(null);

  if (isError) return <PageShell title="Service not found"><Link href="/portal/services" className="text-primary underline">All services</Link></PageShell>;
  if (!s) return <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />;

  async function send() {
    setBusy(true);
    setError(null);
    const { files, file_docs, file_types, ...needs } = requestPayload(s!, draft);
    try {
      setDone(await api.form<{ id: string; number: string }>("/portal/requests",
        formData({ data: JSON.stringify({ service_id: s!.id, ...needs }), files, file_docs, file_types })));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border bg-card p-8 text-center shadow-[var(--card-shadow)]">
        <CheckCircle2 className="mx-auto size-12 text-[var(--tone-success-fg)]" />
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Request sent</h1>
        <p className="mt-2 text-muted-foreground">Your request number is <b className="text-foreground">{done.number}</b>. Our expert will check your documents first.</p>
        <Button asChild className="mt-6"><Link href={`/portal/requests/${done.id}`}>Open the request</Link></Button>
      </div>
    );
  }

  return (
    <PageShell crumbs={[{ label: "Services", href: "/portal/services" }, { label: s.category.name }]} title={s.name} subtitle={s.summary}
      actions={step < 0 && <Button onClick={() => setStep(0)}>Request this service <ArrowRight /></Button>}>
      {step < 0 ? (
        <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
          <Card title="About this service">
            {s.description && <p className="text-sm whitespace-pre-line text-ink-body">{s.description}</p>}
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted-foreground">Timeline</dt><dd className="font-medium">{timelineDays(s.timeline) ?? s.timeline.condition ?? "—"}{timelineDays(s.timeline) && s.timeline.condition && <span className="block text-xs font-normal text-muted-foreground">{s.timeline.condition}</span>}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Payment</dt><dd className="font-medium">{s.payment_text ?? "—"}</dd></div>
            </dl>
            {s.steps.length > 0 && (
              <>
                <h3 className="mt-6 mb-2 font-semibold">How we do it</h3>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-body">{s.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
              </>
            )}
            {s.fees.length > 0 && <><h3 className="mt-6 mb-2 font-semibold">Fees</h3><Fees fees={s.fees} /></>}
            {s.eligibility.length > 0 && <><h3 className="mt-6 mb-2 font-semibold">Who can apply</h3><Lines items={s.eligibility} /></>}
            {s.deadlines.length > 0 && <><h3 className="mt-6 mb-2 font-semibold">Time limits to know</h3><Lines items={s.deadlines} /></>}
            {s.details.length > 0 && <><h3 className="mt-6 mb-2 font-semibold">Good to know</h3><Lines items={s.details} /></>}
          </Card>
          <Card title="Documents we need">
            {s.documents.length ? (
              <ul className="space-y-2 text-sm text-ink-body">
                {s.documents.map((d) => <li key={d.id} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /><span>{d.name}{!d.required && <span className="text-muted-foreground"> (if applicable)</span>}{d.explanation && <span className="block text-xs text-muted-foreground">{d.explanation}</span>}<AcceptedTypes types={d.types} name={d.name} /></span></li>)}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No documents needed to start.</p>}
            <Button className="mt-6 w-full" onClick={() => setStep(0)}>Request this service</Button>
          </Card>
        </div>
      ) : (
        <Card className="max-w-3xl">
          <WizardSteps steps={["What you need", "Check and send"]} current={step} />
          {step === 0 ? <NeedsStep service={s} draft={draft} onChange={setDraft} /> : <NeedsSummary service={s} draft={draft} />}
          <div className="mt-6 space-y-3">
            <FormError>{error}</FormError>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => { setError(null); setStep(step - 1); }}><ArrowLeft /> Back</Button>
              {step === 0
                ? <Button onClick={() => { const p = needsProblem(s, draft); setError(p); if (!p) setStep(1); }}>Continue <ArrowRight /></Button>
                : <Button onClick={send} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Send request</Button>}
            </div>
          </div>
        </Card>
      )}
    </PageShell>
  );
}
