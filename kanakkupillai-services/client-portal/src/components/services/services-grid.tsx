"use client";

import { SearchX } from "lucide-react";

import { ServiceCard } from "@/components/services/service-card";
import { SERVICE_CATEGORIES } from "@/lib/data/service-categories";
import type { Service } from "@/lib/data/services";

export function ServicesGrid({
  services,
  onRequest,
}: {
  services: Service[];
  onRequest: (service: Service) => void;
}) {
  if (services.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 py-20 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <SearchX className="size-6" />
        </div>
        <p className="text-sm font-semibold text-slate-600">No services found</p>
        <p className="max-w-sm text-sm text-slate-400">
          Try a different search term or select another category.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {services.map((service) => (
        <ServiceCard
          key={service.id}
          service={service}
          category={SERVICE_CATEGORIES.find((c) => c.id === service.category)}
          onRequest={onRequest}
        />
      ))}
    </div>
  );
}
