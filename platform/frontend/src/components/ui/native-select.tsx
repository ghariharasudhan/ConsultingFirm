import { ChevronDown } from "lucide-react"
import * as React from "react"
import { cn } from "@/lib/utils"

/** Native select with the CRM's look. Size it with wrapperClassName. */
function NativeSelect({ className, wrapperClassName, children, ...props }: React.ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <span className={cn("relative block w-full", wrapperClassName)}>
      <select
        data-slot="native-select"
        className={cn("h-10 w-full appearance-none rounded-lg border pr-9 pl-3 text-base md:text-sm border-input bg-field text-foreground transition-colors outline-none hover:border-field-hover-border hover:bg-field-hover placeholder:text-muted-foreground focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20", className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  )
}

export { NativeSelect }
