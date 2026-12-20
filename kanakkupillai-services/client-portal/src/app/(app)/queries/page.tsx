import type { Metadata } from "next";
import { MessageCircleQuestion } from "lucide-react";

import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Queries | Client Portal" };

export default function QueriesPage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ComingSoon
        icon={MessageCircleQuestion}
        title="Queries"
        description="Clarifications raised by our audit team on your requests will appear here."
      />
    </main>
  );
}
