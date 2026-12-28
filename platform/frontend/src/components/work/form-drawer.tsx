"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/** The scrolling part of a drawer: section cards on the page canvas. */
export const DRAWER_BODY = "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-background bg-canvas px-6 py-4";

/** One admin form in the right-hand drawer, as in the CRM's "Edit Value & forecast". Put the fields in FormSections. */
export function FormDrawer({ open, onOpenChange, title, description, onSubmit, busy, submitLabel = "Save", children }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; onSubmit: () => void;
  busy?: boolean; submitLabel?: string; children: React.ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent {...(description ? {} : { "aria-describedby": undefined })}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <div className={DRAWER_BODY}>{children}</div>
          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} {submitLabel}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
