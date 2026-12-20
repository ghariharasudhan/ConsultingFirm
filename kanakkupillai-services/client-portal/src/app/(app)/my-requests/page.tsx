import type { Metadata } from "next";
import { FileText } from "lucide-react";

import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "My Requests | Client Portal" };

export default function MyRequestsPage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ComingSoon
        icon={FileText}
        title="My Requests"
        description="Track the status of every service request you've submitted, from documents to delivery."
      />
    </main>
  );
}
