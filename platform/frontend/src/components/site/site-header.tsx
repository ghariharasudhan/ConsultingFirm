"use client";

import { ArrowRight, ChevronDown, LogIn, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoMark, ServiceIcon } from "@/components/shared/bits";
import { Button } from "@/components/ui/button";
import type { Category, ServiceCard } from "@/lib/types";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/#about", label: "About" },
  { href: "/leadership", label: "Leadership" },
  { href: "/#clients", label: "Clients" },
  { href: "/#faq", label: "FAQ" },
  { href: "/#contact", label: "Contact us" },
];

export function SiteHeader({ firmName, categories, services }: { firmName: string; categories: Category[]; services: ServiceCard[] }) {
  const path = usePathname();
  const [mega, setMega] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // Close menus after navigating. Menu links also close on click: the path does not change when you pick the current page.
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setMega(false); setMobile(false); }

  const used = categories.filter((c) => services.some((s) => s.category.id === c.id));
  const openMega = () => { if (closeTimer.current) clearTimeout(closeTimer.current); setMega(true); };
  const closeMega = () => { closeTimer.current = setTimeout(() => setMega(false), 120); };

  return (
    <header className={cn("sticky top-0 z-40 border-b transition-colors", scrolled || mega ? "bg-card/95 backdrop-blur" : "border-transparent bg-background/80 backdrop-blur")}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label={`${firmName} home`}>
          <LogoMark />
          <span className="font-semibold tracking-tight">{firmName}</span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          <div onMouseEnter={openMega} onMouseLeave={closeMega}>
            <button onClick={() => setMega((m) => !m)} aria-expanded={mega} aria-haspopup="true"
              className={cn("flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:text-primary", mega && "text-primary")}>
              Services <ChevronDown className={cn("size-4 transition-transform", mega && "rotate-180")} />
            </button>
          </div>
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:text-primary">{l.label}</Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="outline" className="hidden sm:inline-flex">
            <Link href="/login"><LogIn /> Login</Link>
          </Button>
          <Button asChild className="hidden md:inline-flex">
            <Link href="/request">Get started</Link>
          </Button>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile((m) => !m)} aria-label={mobile ? "Close menu" : "Open menu"} aria-expanded={mobile}>
            {mobile ? <X /> : <Menu />}
          </Button>
        </div>
      </div>

      {/* Services mega menu (desktop) */}
      {mega && (
        <div onMouseEnter={openMega} onMouseLeave={closeMega} className="absolute inset-x-0 top-16 hidden border-b bg-card shadow-lg lg:block">
          <div className="mx-auto grid max-w-7xl grid-cols-4 gap-x-8 gap-y-6 px-6 py-8">
            {used.map((c) => (
              <div key={c.id}>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  <ServiceIcon className="size-4 text-primary" /> {c.name}
                </div>
                <ul className="space-y-1">
                  {services.filter((s) => s.category.id === c.id).map((s) => (
                    <li key={s.id}><Link href={`/services/${s.slug}`} onClick={() => setMega(false)} className="block rounded-md py-1 text-sm hover:text-primary">{s.name}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="col-span-full flex items-center justify-between border-t pt-4 text-sm">
              <span className="text-muted-foreground">{services.length} services across {used.length} practice areas</span>
              <Link href="/services" onClick={() => setMega(false)} className="inline-flex items-center gap-1 font-semibold text-primary">Browse all services <ArrowRight className="size-4" /></Link>
            </div>
          </div>
        </div>
      )}

      {/* Mobile menu */}
      {mobile && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t bg-card lg:hidden">
          <nav className="space-y-1 px-4 py-4" aria-label="Mobile">
            <Link href="/services" onClick={() => setMobile(false)} className="block rounded-lg px-3 py-2.5 font-medium hover:bg-muted">All services</Link>
            {LINKS.map((l) => <Link key={l.href} href={l.href} onClick={() => setMobile(false)} className="block rounded-lg px-3 py-2.5 font-medium hover:bg-muted">{l.label}</Link>)}
            <div className="grid grid-cols-2 gap-2 pt-3">
              <Button asChild variant="outline"><Link href="/login"><LogIn /> Login</Link></Button>
              <Button asChild><Link href="/request">Get started</Link></Button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
