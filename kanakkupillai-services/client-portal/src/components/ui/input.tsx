import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1 text-base shadow-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-blue-400 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-70 md:text-sm",
        className
      )}
      {...props}
    />
  );
}

export { Input };
