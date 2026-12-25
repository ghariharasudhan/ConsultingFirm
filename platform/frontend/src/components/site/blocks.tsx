import { ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The public website's shared look: every page builds its top band, headings, steps and collapsibles from here. */

/** Section heading, styled after bahwancybertek.com: large, regular-weight Poppins in bright blue. */
export const H2 = "font-[family-name:var(--font-poppins)] text-[28px] leading-[1.2] font-normal text-subheading sm:text-[40px]";

/** Navy panel at the top of a page, with space on all four sides: label, title and intro, with an optional card on the right. `center` is the home page: centred, smaller intro. */
export function Band({ label, title, text, aside, center, children }: {
  label: string; title: React.ReactNode; text: string; aside?: React.ReactNode; center?: boolean; children?: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className={cn("grid items-center gap-10 rounded-3xl bg-[var(--brand-strong)] px-5 py-8 text-white sm:p-12", aside && "lg:grid-cols-[1.5fr_1fr]")}>
        <div className={cn("min-w-0", center && "flex flex-col items-center py-4 text-center sm:py-8")}>
          <p className="text-sm font-semibold text-marigold">{label}</p>
          <h1 className="mt-2 text-[32px] leading-[1.1] font-bold tracking-tight sm:text-[40px]">{title}</h1>
          <p className={cn("mt-4 max-w-2xl leading-relaxed text-white/80", center ? "text-sm" : "text-[17px]")}>{text}</p>
          {children}
        </div>
        {aside}
      </div>
    </section>
  );
}

/**
 * One page section. Neighbours alternate: plain (pale blue page background) and `white`.
 * Cards inside use --panel, so they are white on blue and pale blue on white.
 */
export function Section({ id, title, white, className, children }: {
  id?: string; title?: string; white?: boolean; className?: string; children: React.ReactNode;
}) {
  return (
    <section id={id} className={cn("scroll-mt-16", white && "border-y bg-card [--panel:var(--background)]")}>
      <div className={cn("mx-auto max-w-7xl px-4 py-16 sm:px-6", className)}>
        {title && <h2 className={cn("mb-6", H2)}>{title}</h2>}
        {children}
      </div>
    </section>
  );
}

/** Numbered circles joined by a line, text on the right. Reads down the left column, then the right one. */
export function Workflow({ steps }: { steps: React.ReactNode[] }) {
  const half = Math.ceil(steps.length / 2);
  return (
    <div className="rounded-2xl border bg-[var(--panel,var(--card))] p-6 sm:p-8 lg:grid lg:grid-cols-2 lg:gap-x-14">
      {[steps.slice(0, half), steps.slice(half)].map((column, c) => (
        <ol key={c} start={c * half + 1}>
          {column.map((step, i) => {
            const n = c * half + i + 1;
            return (
              <li key={n} className={cn("relative flex gap-5 pb-7", n === steps.length && "pb-0", i === column.length - 1 && "lg:pb-0")}>
                {n < steps.length && <span aria-hidden className={cn("absolute top-14 bottom-0 left-[27px] w-0.5 bg-primary/25", i === column.length - 1 && "lg:hidden")} />}
                <span className={cn("grid size-14 shrink-0 place-items-center rounded-full text-xl font-semibold tabular",
                  n === 1 || n === steps.length ? "bg-primary text-primary-foreground" : "border-2 border-primary/25 bg-secondary text-primary")}>{n}</span>
                <div className="flex min-h-14 flex-col justify-center leading-normal text-ink-body">{step}</div>
              </li>
            );
          })}
        </ol>
      ))}
    </div>
  );
}

/** Collapsible section: light blue heading bar, solid brand colour while open. */
export function Fold({ icon: Icon, title, open, children }: { icon: LucideIcon; title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group overflow-hidden rounded-xl border bg-card [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-3 bg-secondary px-5 py-3.5 text-base font-semibold text-primary transition-colors group-open:bg-primary group-open:text-primary-foreground">
        <Icon className="size-5 shrink-0" aria-hidden />{title}
        <ChevronDown className="ml-auto size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="max-w-4xl p-5">{children}</div>
    </details>
  );
}
