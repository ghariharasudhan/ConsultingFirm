"use client";

import * as React from "react";

import { RequestServiceDialog } from "@/components/services/request-service-dialog";
import { ServiceCategoryFilter } from "@/components/services/service-category-filter";
import { ServiceSearch } from "@/components/services/service-search";
import { ServicesGrid } from "@/components/services/services-grid";
import { ALL_SERVICES_CATEGORY_ID, SERVICE_CATEGORIES } from "@/lib/data/service-categories";
import { SERVICES, type Service } from "@/lib/data/services";

export function ServicesView() {
  const [search, setSearch] = React.useState("");
  const [categoryId, setCategoryId] = React.useState(ALL_SERVICES_CATEGORY_ID);
  const [requestedService, setRequestedService] = React.useState<Service | null>(null);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return SERVICES.filter((service) => {
      if (!service.active) return false;
      if (categoryId !== ALL_SERVICES_CATEGORY_ID && service.category !== categoryId) return false;
      if (!query) return true;
      return (
        service.serviceName.toLowerCase().includes(query) ||
        service.shortDescription.toLowerCase().includes(query) ||
        service.category.toLowerCase().includes(query)
      );
    });
  }, [search, categoryId]);

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Services</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select a service to get started. Our team will guide you through the required documents
          and next steps.
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <ServiceSearch value={search} onChange={setSearch} />
        <ServiceCategoryFilter
          categories={SERVICE_CATEGORIES}
          selectedId={categoryId}
          onSelect={setCategoryId}
        />
      </div>

      <ServicesGrid services={filtered} onRequest={setRequestedService} />

      <RequestServiceDialog service={requestedService} onClose={() => setRequestedService(null)} />
    </div>
  );
}
