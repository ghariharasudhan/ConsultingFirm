"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { FormError } from "@/components/shared/auth-frame";
import { Field, FormSection, PageShell } from "@/components/shared/kit";
import { type Draft, emptyDraft, NeedsStep, needsProblem, requestPayload } from "@/components/shared/request-form";
import { Button } from "@/components/ui/button";
import { SourceSelect } from "@/components/work/customer-drawer";
import { PickList } from "@/components/work/pick-list";
import { useAction } from "@/hooks/use-action";
import { api, formData } from "@/lib/api";
import type { ServiceCard, ServiceDetail, StaffCustomerRow } from "@/lib/types";

type Created = { id: string; number: string; can_open: boolean };

function NewRequest() {
  const router = useRouter();
  const [customer, setCustomer] = useState(useSearchParams().get("customer") ?? "");
  const [source, setSource] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState<string | null>(null);

  const customers = useQuery({ queryKey: ["work", "customers"], queryFn: () => api.get<StaffCustomerRow[]>("/work/customers") });
  const services = useQuery({ queryKey: ["public-services"], queryFn: () => api.get<ServiceCard[]>("/public/catalog/services") });
  const slug = services.data?.find((s) => s.id === serviceId)?.slug;
  const { data: service } = useQuery({ queryKey: ["public-service", slug], enabled: !!slug,
    queryFn: () => api.get<ServiceDetail>(`/public/catalog/services/${encodeURIComponent(slug!)}`) });
  const chosen = customers.data?.find((c) => c.id === customer);

  const create = useAction(() => {
    const { files, file_docs, file_types, ...needs } = requestPayload(service!, draft);
    return api.form<Created>("/work/requests", formData({ data: JSON.stringify({ customer_id: customer, source, service_id: serviceId, ...needs }), files, file_docs, file_types }));
  }, {
    success: (r) => (r.can_open ? `${r.number} created` : `${r.number} created. It is with the team that handles this service.`),
    onDone: (r) => router.replace(r.can_open ? `/work/requests/${r.id}` : `/work/customers/${customer}`),
  });

  function submit() {
    const problem = !chosen ? "Choose the customer." : !source ? "Say how the request was received." : !service ? "Choose the service." : needsProblem(service, draft);
    setError(problem);
    if (!problem) create.mutate();
  }

  return (
    <PageShell className="max-w-4xl" crumbs={[{ label: "My work", href: "/work" }, { label: "New request" }]} title="New request for a customer"
      subtitle="For a request that came by email, phone or WhatsApp. The customer gets an email and sees it in their portal, marked as created by our agent.">
      <form className="space-y-4" onChange={() => setError(null)} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <FormSection n={1} title="Customer" columns={1} note="Only existing customers. A new customer registers on the website first.">
          <PickList label="Customer" placeholder="Name, email, mobile, PAN…" value={customer} onChange={setCustomer} loading={customers.isLoading} autoFocus empty="No customers yet."
            items={(customers.data ?? []).map((c) => ({ id: c.id, title: c.name, sub: [c.number, c.email, c.phone].filter(Boolean).join(" · "), search: [c.pan, c.gstin].join(" ") }))} />
        </FormSection>
        <FormSection n={2} title="How it was received">
          <Field label="Received by" required><SourceSelect value={source} onChange={(e) => setSource(e.target.value)} required /></Field>
        </FormSection>
        <FormSection n={3} title="Service" columns={1}>
          <PickList label="Service" placeholder="Search services" value={serviceId} loading={services.isLoading} empty="No published services."
            onChange={(id) => { setServiceId(id); setDraft((d) => ({ ...d, answers: {}, files: {} })); }}
            items={(services.data ?? []).map((s) => ({ id: s.id, title: s.name, sub: s.category.name, search: s.summary }))} />
        </FormSection>
        {serviceId && (
          <FormSection n={4} title="Details and documents" columns={1}>
            {service ? <NeedsStep service={service} draft={draft} onChange={setDraft} forCustomer /> : <Loader2 className="size-5 animate-spin text-muted-foreground" />}
          </FormSection>
        )}
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" disabled={create.isPending}>{create.isPending && <Loader2 className="animate-spin" />} Create request</Button>
        </div>
      </form>
    </PageShell>
  );
}

export default function NewRequestPage() {
  return <Suspense><NewRequest /></Suspense>;
}
