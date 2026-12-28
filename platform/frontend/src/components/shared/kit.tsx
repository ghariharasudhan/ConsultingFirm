"use client";

import { Check, ChevronRight, Lock, type LucideIcon, Search } from "lucide-react";
import Link from "next/link";
import { Children } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/types";

/*
 * Shared screen parts, copied from CRMpulse (C:\dev\crm frontend: page-shell, register-table, filter-toolbar,
 * scope-tiles, glass-kit). Change the look here, never on a page.
 */

/** The standard screen frame: page-name pill, light title row with actions, then content. */
export function PageShell({ crumbs, title, subtitle, actions, children, className }: {
  crumbs?: { label: string; href?: string }[]; title: React.ReactNode; subtitle?: React.ReactNode;
  actions?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("mx-auto max-w-[1400px]", className)}>
      {crumbs && crumbs.length > 0 && (
        <div className="mb-3.5 pt-4 xl:pt-6">
          <nav aria-label="Breadcrumb" className="inline-flex min-h-[26px] flex-wrap items-center gap-1.5 rounded-full border border-card bg-glass-soft px-3 text-xs font-medium text-link">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />}
                {c.href ? <Link href={c.href} className="hover:underline">{c.label}</Link> : <span>{c.label}</span>}
              </span>
            ))}
          </nav>
        </div>
      )}
      <div className="flex flex-col gap-x-6 gap-y-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="mb-2 text-[34px] leading-[1.1] font-normal tracking-[-.03em]">{title}</h1>
          {subtitle && <div className="text-sm text-muted-foreground">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="mt-5">{children}</div>
    </div>
  );
}

/** A frosted card. With a title it gets a header row. */
export function Card({ title, subtitle, actions, children, className, bodyClassName, id }: {
  title?: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode;
  className?: string; bodyClassName?: string; id?: string;
}) {
  return (
    <section id={id} className={cn("rounded-2xl border border-glass-line bg-glass-card shadow-card backdrop-blur-[14px]", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="min-w-0">
            {title && <h2 className="text-md font-semibold">{title}</h2>}
            {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** "• Section" heading. */
export function SectionTitle({ children, hint, actions, className }: {
  children: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("mt-7 mb-3 flex flex-wrap items-baseline gap-2.5", className)}>
      <span className="size-2 -translate-y-0.5 rounded-full bg-[var(--tone-info-fg)]" aria-hidden />
      <h2 className="text-lg font-semibold">{children}</h2>
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** The tinted band that holds a row of tiles. Set the columns with className. */
export function TileBand({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mb-4 grid gap-1 rounded-2xl border border-glass-line bg-tint p-2 shadow-card", className)}>{children}</div>;
}

/** KPI / filter tile inside a TileBand; the selected one is raised. */
export function Tile({ label, value, hint, onClick, active, tone }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; onClick?: () => void; active?: boolean; tone?: Tone;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick} aria-pressed={onClick ? !!active : undefined}
      className={cn("flex min-w-0 flex-col gap-1 rounded-xl p-4 text-left transition-colors",
        active ? "bg-card shadow-sm" : onClick && "hover:bg-accent")}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-[28px] leading-[1.05] font-normal tracking-[-.03em] tabular",
        value !== 0 && tone === "danger" && "text-[var(--tone-danger-fg)]", value !== 0 && tone === "action" && "text-[var(--tone-action-fg)]",
        value !== 0 && tone === "violet" && "text-[var(--tone-violet-fg)]")}>{value}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </Comp>
  );
}

export type Step = { label: string; sub?: string; state: "done" | "current" | "waiting" | "todo" };

/** Numbered stage stepper. */
export function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex flex-wrap gap-y-3">
      {steps.map((s, i) => (
        <li key={i} className="flex min-w-[120px] flex-1 items-start gap-2.5">
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold",
            s.state === "done" && "border-secondary bg-secondary text-secondary-foreground",
            s.state === "current" && "border-primary bg-primary text-primary-foreground",
            s.state === "waiting" && "border-[var(--tone-danger-fg)] bg-[var(--tone-danger-fg)] text-white",
            s.state === "todo" && "border-border bg-card text-muted-foreground")}>
            {s.state === "done" ? <Check className="size-3.5" /> : i + 1}
          </span>
          <span className="min-w-0 pt-0.5">
            <span className={cn("block text-sm", s.state === "todo" ? "text-muted-foreground" : "font-medium",
              s.state === "waiting" && "text-[var(--tone-danger-fg)]")}>{s.label}</span>
            {s.sub && <span className={cn("block text-xs", s.state === "current" ? "font-semibold text-[var(--tone-info-fg)]"
              : s.state === "waiting" ? "font-semibold text-[var(--tone-danger-fg)]" : "text-muted-foreground")}>{s.sub}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The tinted "Next step" panel that says what the viewer should do now. */
export function NextStep({ title = "Next step", children, tone = "info", className }: {
  title?: string; children: React.ReactNode; tone?: "info" | "action" | "danger" | "success"; className?: string;
}) {
  return (
    <div className={cn("rounded-2xl border p-4", `tone-${tone}`, "border-current/15", className)}>
      <div className="text-2xs font-bold tracking-wider uppercase opacity-80">{title}</div>
      <div className="mt-1.5 text-sm text-foreground">{children}</div>
    </div>
  );
}

/** Says why the content below can be read but not worked on. */
export function ViewOnly({ children }: { children: React.ReactNode }) {
  return (
    <p className="tone-muted flex items-start gap-2 rounded-xl border border-dashed border-current/30 px-4 py-2.5 text-sm">
      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /><span><b className="font-semibold">View only.</b> {children}</span>
    </p>
  );
}

/** Table card; lists use ListTable, which adds export and page numbers. Header cells are styled once in globals.css; the last column holds RowActions when there are any. */
export function DataTable({ children, className, header, footer }: {
  children: React.ReactNode; className?: string; header?: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <div className={cn("overflow-hidden rounded-2xl border border-glass-line bg-glass-card shadow-card backdrop-blur-[14px]", className)}>
      {header}
      <div className="overflow-x-auto">
        <table className={cn("w-full text-sm [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle [&_th]:px-4 [&_th]:py-3 [&_th]:text-left",
          "[&_tbody_tr]:border-t [&_tbody_tr]:bg-card [&_tbody_tr:first-child]:border-t-0 [&_tbody_tr:nth-child(even)]:bg-row-alt [&_tbody_tr:hover]:bg-row-hover",
          "[&_tbody_tr:hover>:first-child]:shadow-[inset_3px_0_0_var(--primary)]")}>
          {children}
        </table>
      </div>
      {footer}
    </div>
  );
}

/** Name with initials and a second line, for the first column of people lists. */
export function Person({ name, sub }: { name: string; sub?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden className="inline-grid size-[30px] flex-none place-items-center rounded-full bg-secondary text-2xs font-semibold text-secondary-foreground">{initials(name)}</span>
      <div className="min-w-0">
        <div className="truncate text-ink-body">{name}</div>
        {sub && <div className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</div>}
      </div>
    </div>
  );
}

/** Header cell of the actions column. */
export function ActionsHead() {
  return <th className="w-px"><span className="block text-right">Actions</span></th>;
}

/** Right-aligned icon buttons at the end of a table row. */
export function RowActions({ children }: { children?: React.ReactNode }) {
  return <td className="w-px"><div className="flex justify-end gap-1">{children}</div></td>;
}

export function RowAction({ icon: Icon, label, onClick, disabled }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-link disabled:opacity-50">
      <Icon className="size-4" />
    </button>
  );
}

/** Row of pill filters above a table. Reset shows while a filter is set. */
export function FilterBar({ children, active, onReset, aside }: { children: React.ReactNode; active?: boolean; onReset?: () => void; aside?: React.ReactNode }) {
  return (
    <div role="toolbar" aria-label="Filters" className="mb-4 flex flex-wrap items-center gap-2 py-2.5">
      {children}
      {active && onReset && (
        <button type="button" onClick={onReset} className="h-10 rounded-full px-3.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground">Reset</button>
      )}
      {aside && <div className="ml-auto text-sm text-muted-foreground">{aside}</div>}
    </div>
  );
}

export function SearchFilter({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <label className={cn("relative flex h-10 max-w-65 min-w-45 flex-[1_1_11.25rem] items-center rounded-full border border-card bg-glass shadow-card focus-within:border-ring", className)}>
      <Search className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" aria-hidden />
      <input type="search" {...props} className="h-full w-full rounded-full bg-transparent pr-3.5 pl-9 text-sm outline-none placeholder:text-muted-foreground" />
    </label>
  );
}

/** Pill select; outlined while a value is chosen (the empty value means "all"). */
export function SelectFilter({ wrapperClassName, ...props }: React.ComponentProps<typeof NativeSelect>) {
  return <NativeSelect wrapperClassName={cn("w-44", wrapperClassName)}
    className={cn("rounded-full pl-3.5 font-medium shadow-card", props.value ? "border-link bg-card" : "border-card bg-glass")} {...props} />;
}

/** Pill filter buttons. */
export function Pills<T extends string>({ value, options, onChange, className }: {
  value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)} role="group">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={cn("inline-flex h-8 items-center gap-[7px] rounded-full border px-3.5 text-sm transition-colors",
            value === o.value ? "border-primary bg-primary font-semibold text-primary-foreground" : "bg-glass-soft text-ink-body hover:text-foreground")}>
          {o.label}{o.count !== undefined && <span className="opacity-70 tabular">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Vertical tabs on the left, the chosen one's content on the right (CRM list-detail). `locked` marks one the viewer can open
 *  but not work in. On narrow screens the tabs become a strip on top. */
export function ListDetail<T extends string>({ label, items, selectedId, onSelect, children }: {
  label: string; items: { id: T; label: string; meta?: string; count?: number; locked?: boolean }[]; selectedId: T; onSelect: (id: T) => void; children: React.ReactNode;
}) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label={label} className="flex min-w-0 gap-1.5 overflow-x-auto lg:flex-col lg:overflow-visible">
        {items.map((item) => {
          const on = item.id === selectedId;
          return (
            <button key={item.id} type="button" aria-current={on ? "true" : undefined} onClick={() => onSelect(item.id)}
              className={cn("relative flex min-w-48 shrink-0 items-center gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors lg:min-w-0",
                on ? "border-primary bg-primary text-primary-foreground" : "border-glass-line bg-glass-card hover:bg-accent")}>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-sm font-semibold", item.locked && !on && "text-muted-foreground")}>{item.label}</span>
                {item.meta && <span className={cn("block truncate text-xs", on ? "opacity-80" : "text-muted-foreground")}>{item.meta}</span>}
              </span>
              {item.locked && <><Lock className={cn("size-3.5 shrink-0", !on && "text-muted-foreground")} aria-hidden /><span className="sr-only">View only</span></>}
              {item.count !== undefined && !(item.locked && !item.count) && (
                <span className={cn("inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-2xs font-semibold tabular",
                  on ? "bg-primary-foreground/20" : "bg-secondary text-secondary-foreground")}>{item.count}</span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Divided rows inside a Card with bodyClassName="p-0" (CRM role page). `empty` shows when there are none. */
export function Rows({ children, empty }: { children?: React.ReactNode; empty?: string }) {
  if (empty && Children.toArray(children).length === 0) return <p className="px-5 py-3 text-sm text-muted-foreground">{empty}</p>;
  return <ul className="divide-y divide-line-soft">{children}</ul>;
}

/** One row: bold label on the left, content on the right. Pass htmlFor when the row holds a single control. */
export function Row({ label, hint, htmlFor, required, children }: {
  label: string; hint?: React.ReactNode; htmlFor?: string; required?: boolean; children: React.ReactNode;
}) {
  const Label = htmlFor ? "label" : "span";
  return (
    <li className="grid gap-2 px-5 py-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
      <div className="min-w-0 sm:pt-0.5">
        <Label htmlFor={htmlFor} className="text-sm font-semibold break-words">{label}{required && <span className="text-[var(--tone-danger-fg)]"> *</span>}</Label>
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
      </div>
      <div className="min-w-0 self-center">{children}</div>
    </li>
  );
}

/** A numbered white card of fields in a drawer (CRM "Edit Value & forecast"). Fields sit two per row;
 *  give one className="sm:col-span-2" for the full width, or pass columns={1}. */
export function FormSection({ n, title, note, columns = 2, children }: {
  n?: number; title: string; note?: React.ReactNode; columns?: 1 | 2; children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-[18px] rounded-2xl border border-glass-line bg-glass-card p-5 shadow-card backdrop-blur-[14px] sm:p-6 [&_[data-slot=field-hint]]:italic [&_[data-slot=field-label]]:block [&_[data-slot=field-label]]:font-bold [&_[data-slot=field-label]]:tracking-wide">
      <div className="flex items-start gap-3">
        {n !== undefined && <span aria-hidden className="inline-grid size-[26px] flex-none place-items-center rounded-full tone-info text-xs font-semibold">{n}</span>}
        <div className="min-w-0 flex-1">
          <h2 className="mt-0.5 text-md font-semibold">{title}</h2>
          {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
        </div>
      </div>
      <div className={cn("grid items-start gap-x-6 gap-y-[18px]", columns === 2 && "sm:grid-cols-2")}>{children}</div>
    </section>
  );
}

/** A tick box in a FormSection, with an optional explanation under it. */
export function CheckField({ label, hint, className, ...props }: { label: React.ReactNode; hint?: React.ReactNode } & React.ComponentProps<"input">) {
  return (
    <label className={cn("flex items-start gap-2 text-sm", className)}>
      <input type="checkbox" className="mt-0.5 shrink-0" {...props} />
      <span>{label}{hint && <span data-slot="field-hint" className="block text-xs text-muted-foreground">{hint}</span>}</span>
    </label>
  );
}

/** Label + control + hint. */
export function Field({ label, hint, error, children, className, required }: {
  label: string; hint?: React.ReactNode; error?: string | null; children: React.ReactNode; className?: string; required?: boolean;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span data-slot="field-label" className="text-sm font-medium">{label}{required && <span className="text-[var(--tone-danger-fg)]"> *</span>}</span>
      {children}
      {error ? <span className="block text-xs text-[var(--tone-danger-fg)]">{error}</span>
        : hint ? <span data-slot="field-hint" className="block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

/** Definition list of label/value pairs. */
export function Facts({ items, className }: { items: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="truncate text-sm font-medium">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
