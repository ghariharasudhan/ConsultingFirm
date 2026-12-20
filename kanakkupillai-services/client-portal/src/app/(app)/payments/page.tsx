import type { Metadata } from "next";
import { CreditCard } from "lucide-react";

import { ComingSoon } from "@/components/shell/coming-soon";

export const metadata: Metadata = { title: "Payments | Client Portal" };

export default function PaymentsPage() {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 px-10 py-8">
      <ComingSoon
        icon={CreditCard}
        title="Payments"
        description="Invoices and payment status for your service requests will appear here."
      />
    </main>
  );
}
