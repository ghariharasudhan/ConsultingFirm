import type { Metadata } from "next";
import { FolderOpen } from "lucide-react";

import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Documents | Client Portal" };

export default function DocumentsPage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ComingSoon
        icon={FolderOpen}
        title="Documents"
        description="Documents you've uploaded for your service requests will be available here."
      />
    </main>
  );
}
