"use client";

import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api";
import type { ServiceCard } from "@/lib/types";

export function ContactForm({ services, defaultServiceId }: { services: ServiceCard[]; defaultServiceId?: string }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", company: "", service_id: defaultServiceId ?? "", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await api.post("/public/enquiries", { ...form, phone: form.phone || null, company: form.company || null, service_id: form.service_id || null });
      setState("sent");
    } catch (err) {
      setError(errorMessage(err));
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border bg-card p-10 text-center">
        <CheckCircle2 className="size-12 text-[var(--tone-success-fg)]" />
        <h3 className="text-xl font-semibold">Thanks, {form.name.split(" ")[0]}!</h3>
        <p className="max-w-sm text-muted-foreground">We&apos;ve received your message. Someone from our team will get back to you within one working day.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="c-name" label="Your name"><Input id="c-name" required minLength={2} value={form.name} onChange={set("name")} className="h-11" autoComplete="name" /></Field>
        <Field id="c-email" label="Email"><Input id="c-email" type="email" required value={form.email} onChange={set("email")} className="h-11" autoComplete="email" /></Field>
        <Field id="c-phone" label="Phone (optional)"><Input id="c-phone" type="tel" value={form.phone} onChange={set("phone")} className="h-11" autoComplete="tel" /></Field>
        <Field id="c-company" label="Company (optional)"><Input id="c-company" value={form.company} onChange={set("company")} className="h-11" autoComplete="organization" /></Field>
      </div>
      <Field id="c-service" label="What do you need help with?">
        <select id="c-service" value={form.service_id} onChange={set("service_id")} className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">
          <option value="">Not sure yet / something else</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>
      <Field id="c-msg" label="Message"><Textarea id="c-msg" required minLength={5} rows={4} value={form.message} onChange={set("message")} placeholder="Tell us a little about your business and what you need." /></Field>
      {/* Honeypot – hidden from people, filled by bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} className="hidden" aria-hidden />
      {error && <p className="rounded-lg tone-danger px-3 py-2 text-sm" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">We use your details only to respond to this enquiry.</p>
        <Button type="submit" className="h-11 rounded-xl px-6" disabled={state === "sending"}>
          {state === "sending" ? <Loader2 className="animate-spin" /> : <Send />} Send message
        </Button>
      </div>
    </form>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>;
}
