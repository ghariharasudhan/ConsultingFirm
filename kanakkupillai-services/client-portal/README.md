# Client Portal — Services Prototype

Prototype of the post-login **Client Portal** for the Audit, Tax, Accounting and Compliance
Services Platform. Scope for this iteration is the **Services page** plus the application shell
(header + navigation) — see [`../client-development.md`](../client-development.md) for the brief.

## Stack

Mirrors the stack used in `ProjectGovernance/frontend`: Next.js (App Router), React, TypeScript,
Tailwind CSS v4, shadcn/ui (`radix-nova` style) on top of `radix-ui`, and `lucide-react` icons.

## Getting started

```bash
npm install
npm run dev
```

Then open http://localhost:3000 — it redirects to `/services`.

## Structure

- `src/app/(app)/services` — the Services page route.
- `src/app/(app)/{dashboard,my-requests,queries,payments,documents,profile}` — placeholder
  "coming soon" routes so the left navigation has somewhere to go; not built out yet.
- `src/components/shell` — `AppHeader`, `AppSidebar`, and related header pieces.
- `src/components/services` — `ServiceSearch`, `ServiceCategoryFilter`, `ServiceCard`,
  `ServicesGrid`, and the `ServicesView` that composes them.
- `src/lib/data/services.ts` — the service catalogue (sample data today; shaped so a real API can
  replace it without touching any component).
- `src/lib/data/service-categories.ts` — the category list, kept separate from services so new
  categories don't require editing service records.
