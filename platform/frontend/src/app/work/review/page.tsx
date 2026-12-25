"use client";

import { RequestList } from "@/components/work/request-table";

export default function ReviewQueue() {
  return <RequestList view="review" title="Review" subtitle="Work items sent for review. Approve each one or ask for changes." />;
}
