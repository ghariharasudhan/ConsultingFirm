"use client";

import { RequestList } from "@/components/work/request-table";

export default function FinanceQueue() {
  return <RequestList view="finance" title="Finance" subtitle="Requests in a payment status: request the amount, then confirm the customer's payment."
    extraTiles={[{ key: "fin", label: "Waiting on Finance", test: (r) => r.pending_with === "finance", tone: "danger" }]} />;
}
