"use client";

import { Clock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SERVICE_ICON_MAP } from "@/components/services/service-icon-map";
import type { ServiceCategory } from "@/lib/data/service-categories";
import type { Service } from "@/lib/data/services";

export function ServiceCard({
  service,
  category,
  onRequest,
}: {
  service: Service;
  category: ServiceCategory | undefined;
  onRequest: (service: Service) => void;
}) {
  const Icon = SERVICE_ICON_MAP[service.icon];

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#eaf2f8] text-[#0f3d5c]">
          <Icon className="size-5" />
        </div>
        {category ? (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            {category.label}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-1.5">
        <h3 className="text-[15px] font-bold text-slate-900">{service.serviceName}</h3>
        <p className="text-sm leading-relaxed text-slate-500">{service.shortDescription}</p>
      </div>

      {service.turnaroundTime ? (
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
          <Clock className="size-3.5" />
          {service.turnaroundTime}
        </div>
      ) : null}

      <Button className="mt-1 w-full" onClick={() => onRequest(service)}>
        Request Service
      </Button>
    </div>
  );
}
