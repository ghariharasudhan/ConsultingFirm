"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthFrame, FormError } from "@/components/shared/auth-frame";
import { Field } from "@/components/shared/kit";
import {
  type Draft, emptyDraft, NeedsStep, NeedsSummary, needsProblem, requestPayload, WizardSteps,
} from "@/components/shared/request-form";
import { SignInForm } from "@/components/shared/sign-in-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { api, errorMessage, formData } from "@/lib/api";
import { timelineDays } from "@/lib/format";
import type { ServiceCard, ServiceDetail } from "@/lib/types";

type About = {
  full_name: string; email: string; phone: string; customer_kind: "business" | "individual" | "trust";
  business_name: string; business_type: string; pan: string; gstin: string; city: string; state_name: string;
};
const emptyAbout: About = { full_name: "", email: "", phone: "", customer_kind: "business", business_name: "", business_type: "",
  pan: "", gstin: "", city: "", state_name: "" };
const BUSINESS_TYPES = ["Proprietorship", "Partnership", "LLP", "Private limited", "Public limited", "Other"];
const STEPS = ["About you", "What you need", "Check and send"];

function aboutProblem(a: About): string | null {
  if (a.full_name.trim().length < 2) return "Enter your full name.";
  if (!/^\S+@\S+\.\S+$/.test(a.email)) return "Enter a valid email. It becomes your user ID.";
  if (a.phone.replace(/\D/g, "").length < 8) return "Enter your mobile number.";
  if (a.customer_kind !== "individual" && !a.business_name.trim()) return "Enter the business or trust name.";
  if (a.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(a.pan)) return "PAN should look like ABCDE1234F.";
  if (a.gstin && a.gstin.length !== 15) return "GSTIN has 15 characters.";
  return null;
}

function RequestService() {
  const router = useRouter();
  const params = useSearchParams();
  const [slug, setSlug] = useState(params.get("service") ?? "");
  const services = useQuery({ queryKey: ["public-services"], queryFn: () => api.get<ServiceCard[]>("/public/catalog/services") });
  const service = useQuery({ queryKey: ["public-service", slug], enabled: !!slug,
    queryFn: () => api.get<ServiceDetail>(`/public/catalog/services/${encodeURIComponent(slug)}`) });
  const [step, setStep] = useState(0);
  const [about, setAbout] = useState<About>(emptyAbout);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ number: string; email: string } | null>(null);
  const s = service.data;
  const setA = (patch: Partial<About>) => setAbout((a) => ({ ...a, ...patch }));

  function pick(next: string) {
    setSlug(next);
    setDraft(emptyDraft());
    if (step > 1) setStep(1);
  }

  function goNext() {
    const problem = step === 0 ? aboutProblem(about) : step === 1 ? (!s ? "Pick a service." : needsProblem(s, draft)) : null;
    setError(problem);
    if (!problem) setStep(step + 1);
  }

  async function send() {
    if (!s) return;
    if (!terms) return setError("Accept the terms to continue.");
    setBusy(true);
    setError(null);
    const { files, file_docs, file_types, ...needs } = requestPayload(s, draft);
    const body = { ...about, pan: about.pan || null, gstin: about.gstin || null, service_id: s.id, ...needs, accept_terms: true };
    try {
      setDone(await api.form<{ number: string; email: string }>("/public/registrations",
        formData({ data: JSON.stringify(body), files, file_docs, file_types })));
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
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Sent for approval</h1>
        <p className="mt-2 text-muted-foreground">Your registration number is <b className="text-foreground">{done.number}</b>.</p>
        <p className="mt-4 text-sm text-muted-foreground">Our team checks your details. Once approved, we email <b>{done.email}</b> your user ID,
          your customer number and a link to set your password. Your request starts at the same time.</p>
        <Button asChild variant="outline" className="mt-6"><Link href="/">Back to the website</Link></Button>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-3xl font-normal tracking-[-.03em] sm:text-4xl">Request a service</h1>
      <div className="mt-5 max-w-xl">
        <Field label="Service">
          <NativeSelect value={slug} onChange={(e) => pick(e.target.value)}>
            <option value="">Choose a service…</option>
            {services.data?.map((x) => <option key={x.id} value={x.slug}>{x.category.name} · {x.name}</option>)}
          </NativeSelect>
        </Field>
        {s && <p className="mt-2 text-sm text-muted-foreground">{s.summary}{timelineDays(s.timeline) && ` · ${timelineDays(s.timeline)}`}{s.payment_text && ` · ${s.payment_text}`}</p>}
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
        <section className="rounded-3xl border bg-card p-6 shadow-[var(--card-shadow)]">
          <h2 className="text-lg font-semibold">Existing customer</h2>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">Sign in and request the service from your portal.</p>
          <SignInForm idPrefix="existing" onSignedIn={(kind) =>
            router.replace(kind === "customer" ? (slug ? `/portal/services/${slug}` : "/portal/services") : "/work")} />
        </section>

        <section className="rounded-3xl border bg-card p-6 shadow-[var(--card-shadow)] sm:p-8">
          <h2 className="text-lg font-semibold">New customer</h2>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">Register and send your request in one go. We approve it and email you your user ID.</p>
          <WizardSteps steps={STEPS} current={step} />

          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" required><Input value={about.full_name} onChange={(e) => setA({ full_name: e.target.value })} autoComplete="name" /></Field>
              <Field label="Email" required hint="This becomes your user ID"><Input type="email" value={about.email} onChange={(e) => setA({ email: e.target.value })} autoComplete="email" /></Field>
              <Field label="Mobile" required><Input type="tel" value={about.phone} onChange={(e) => setA({ phone: e.target.value })} autoComplete="tel" /></Field>
              <Field label="You are">
                <NativeSelect value={about.customer_kind} onChange={(e) => setA({ customer_kind: e.target.value as About["customer_kind"] })}>
                  <option value="business">A business</option><option value="individual">An individual</option><option value="trust">A trust or society</option>
                </NativeSelect>
              </Field>
              {about.customer_kind !== "individual" && (
                <>
                  <Field label={about.customer_kind === "trust" ? "Trust name" : "Business name"} required>
                    <Input value={about.business_name} onChange={(e) => setA({ business_name: e.target.value })} autoComplete="organization" />
                  </Field>
                  {about.customer_kind === "business" && (
                    <Field label="Business type">
                      <NativeSelect value={about.business_type} onChange={(e) => setA({ business_type: e.target.value })}>
                        <option value="">Choose…</option>{BUSINESS_TYPES.map((b) => <option key={b}>{b}</option>)}
                      </NativeSelect>
                    </Field>
                  )}
                </>
              )}
              <Field label="PAN" hint="Optional"><Input className="uppercase" maxLength={10} value={about.pan} onChange={(e) => setA({ pan: e.target.value.toUpperCase() })} /></Field>
              <Field label="GSTIN" hint="Optional"><Input className="uppercase" maxLength={15} value={about.gstin} onChange={(e) => setA({ gstin: e.target.value.toUpperCase() })} /></Field>
              <Field label="City"><Input value={about.city} onChange={(e) => setA({ city: e.target.value })} autoComplete="address-level2" /></Field>
              <Field label="State"><Input value={about.state_name} onChange={(e) => setA({ state_name: e.target.value })} autoComplete="address-level1" /></Field>
            </div>
          )}

          {step === 1 && (s ? <NeedsStep service={s} draft={draft} onChange={setDraft} />
            : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Choose a service above to continue.</p>)}

          {step === 2 && s && (
            <div className="space-y-5">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[["Name", about.full_name], ["Email (user ID)", about.email], ["Mobile", about.phone],
                  ["Customer", about.customer_kind === "individual" ? "Individual" : about.business_name],
                  ["PAN", about.pan], ["GSTIN", about.gstin]].map(([k, v]) => (
                  <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium">{v || "—"}</dd></div>
                ))}
              </dl>
              <hr />
              <NeedsSummary service={s} draft={draft} />
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} className="mt-0.5" />
                <span>I confirm these details are correct and agree to be contacted about this request.</span>
              </label>
            </div>
          )}

          <div className="mt-6 space-y-3">
            <FormError>{error}</FormError>
            <div className="flex items-center justify-between gap-3">
              {step > 0 ? <Button variant="ghost" onClick={() => { setError(null); setStep(step - 1); }}><ArrowLeft /> Back</Button> : <span />}
              {step < 2 ? <Button onClick={goNext}>Continue <ArrowRight /></Button>
                : <Button onClick={send} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Send for approval</Button>}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

export default function RequestPage() {
  return <AuthFrame wide><Suspense><RequestService /></Suspense></AuthFrame>;
}
