import type { Metadata } from "next";
import { ServicesExplorer } from "@/components/site/services-explorer";
import { publicCategories, publicServices } from "@/lib/server-api";

export const metadata: Metadata = {
  title: "Services",
  description: "Business registration, GST, income tax, audit, company compliance, accounting and trademark services.",
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ q }, services, categories] = await Promise.all([searchParams, publicServices(), publicCategories()]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <p className="text-sm font-semibold tracking-wider text-primary uppercase">Services</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">All services</h1>
      <p className="mt-3 mb-10 max-w-2xl text-lg text-muted-foreground">
        Choose a service to see what&apos;s included, the documents you&apos;ll need, typical timelines and fees.
      </p>
      {/* key: remount with the new query when the header/hero search changes it */}
      <ServicesExplorer key={q ?? ""} services={services} categories={categories} initialQuery={q ?? ""} />
    </div>
  );
}
