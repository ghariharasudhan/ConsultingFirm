"use client";

import { Check, CircleDashed } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { Service } from "@/lib/data/services";

const STEPS = ["Request Details", "Documents", "Review & Submit"];

// Placeholder only — demonstrates where the user lands from the Services
// page. The actual request workflow (documents, submission, ...) is a later
// iteration; see client-development.md.
export function RequestServiceDialog({
  service,
  onClose,
}: {
  service: Service | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={service !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request {service?.serviceName}</DialogTitle>
          <DialogDescription>
            This is a preview of the request flow. Full document upload and submission will be
            available in a later release.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex flex-col gap-3">
          {STEPS.map((label, index) => (
            <li key={label} className="flex items-center gap-3">
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                  index === 0
                    ? "border-[#0f3d5c] bg-[#0f3d5c] text-white"
                    : "border-slate-200 bg-white text-slate-400"
                )}
              >
                {index === 0 ? <Check className="size-3.5" /> : index + 1}
              </span>
              <span className={cn("text-sm font-semibold", index === 0 ? "text-slate-900" : "text-slate-400")}>
                Step {index + 1} – {label}
              </span>
              {index !== 0 ? <CircleDashed className="ml-auto size-4 text-slate-300" /> : null}
            </li>
          ))}
        </ol>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
