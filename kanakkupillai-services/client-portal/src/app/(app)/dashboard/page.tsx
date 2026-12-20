import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";

import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Dashboard | Client Portal" };

export default function DashboardPage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ComingSoon
        icon={LayoutGrid}
        title="Dashboard"
        description="A summary of your active requests, queries and payments will appear here."
      />
    </main>
  );
}
