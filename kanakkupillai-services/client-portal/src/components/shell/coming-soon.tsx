import type { LucideIcon } from "lucide-react";

// Placeholder body for every nav destination outside Services, which is the
// only screen this prototype builds out — see client-development.md.
export function ComingSoon({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-1 flex-col">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <Icon className="size-6" />
        </div>
        <p className="text-sm font-semibold text-slate-600">Coming soon</p>
        <p className="max-w-sm text-sm text-slate-400">{description}</p>
      </div>
    </div>
  );
}
