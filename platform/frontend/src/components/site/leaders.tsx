import { LEADERS } from "@/content/site";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLOURS = ["#00a0e4", "var(--brand)", "oklch(0.55 0.11 250)", "oklch(0.6 0.13 60)", "oklch(0.5 0.1 300)", "oklch(0.55 0.1 160)"];

/** Leaders in the order listed, all shown the same way. `limit` is the home page teaser. */
export function Leaders({ limit, className }: { limit?: number; className?: string }) {
  return (
    <div className={cn("grid gap-6 sm:grid-cols-2", className)}>
      {LEADERS.slice(0, limit).map((p, i) => (
        <article key={p.name} className="rounded-2xl border bg-[var(--panel,var(--card))] p-6">
          <div className="grid size-20 place-items-center rounded-2xl text-2xl font-semibold text-white" style={{ background: COLOURS[i % COLOURS.length] }} aria-hidden>
            {initials(p.name)}
          </div>
          <h3 className="mt-5 text-md font-semibold">{p.name}</h3>
          <p className="text-sm font-medium text-primary">{p.role}</p>
          {p.creds && <p className="text-xs text-muted-foreground">{p.creds}</p>}
          <p className="mt-3 text-sm text-muted-foreground">{p.bio}</p>
        </article>
      ))}
    </div>
  );
}
