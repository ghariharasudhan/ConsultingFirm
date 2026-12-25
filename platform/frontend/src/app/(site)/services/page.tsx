import type { Metadata } from "next";
import { Band } from "@/components/site/blocks";
import { ServicesExplorer } from "@/components/site/services-explorer";
import { publicCategories, publicServices } from "@/lib/server-api";

export const metadata: Metadata = {
  title: "Services",
  description: "Business registration, GST, income tax, audit, company compliance, accounting and trademark services.",
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const [{ q, category }, services, categories] = await Promise.all([searchParams, publicServices(), publicCategories()]);
  const chosen = categories.some((c) => c.id === category) ? category : "all";
  return (
    <>
      <Band label="Services" title="All services" text="Choose a service to see what's included, the documents you'll need, typical timelines and fees." />
      <div className="mx-auto max-w-7xl px-4 pt-8 pb-14 sm:px-6">
        {/* key: remount with the new query when the header/hero search changes it */}
        <ServicesExplorer key={`${q ?? ""}|${chosen}`} services={services} categories={categories} initialQuery={q ?? ""} initialCategory={chosen} />
      </div>
    </>
  );
}
