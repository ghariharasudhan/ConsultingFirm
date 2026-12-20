import type { Metadata } from "next";
import { User } from "lucide-react";

import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Profile | Client Portal" };

export default function ProfilePage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ComingSoon
        icon={User}
        title="Profile"
        description="Manage your company details and contacts here."
      />
    </main>
  );
}
