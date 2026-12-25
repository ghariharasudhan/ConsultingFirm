"use client";

import { RequestList } from "@/components/work/request-table";

export default function TeamQueue() {
  return <RequestList view="team" title="Team queue" subtitle="Every request of your teams. Allocate a new one to yourself to start."
    extraTiles={[{ key: "new", label: "Not allocated", test: (r) => !r.assignee_id, tone: "action" }]} />;
}
