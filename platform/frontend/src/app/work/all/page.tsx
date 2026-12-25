"use client";

import { RequestList } from "@/components/work/request-table";

export default function AllRequests() {
  return <RequestList view="all" title="All requests" subtitle="Every request across all teams." />;
}
