import type { Metadata } from "next";

import { ServicesView } from "@/components/services/services-view";

export const metadata: Metadata = { title: "Services | Client Portal" };

export default function ServicesPage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ServicesView />
    </main>
  );
}
