import { Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/shared/bits";
import { SITE } from "@/content/site";
import type { Category, ServiceCard } from "@/lib/types";

export function SiteFooter({ firmName, categories, services }: { firmName: string; categories: Category[]; services: ServiceCard[] }) {
  const used = categories.filter((c) => services.some((s) => s.category_code === c.code)).slice(0, 4);
  return (
    <footer className="bg-[var(--brand-strong)] text-white/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <div className="flex items-center gap-2.5 text-white">
            <LogoMark className="[&_rect]:fill-white/10" />
            <span className="font-semibold">{firmName}</span>
          </div>
          <p className="mt-3 max-w-xs text-sm">{SITE.tagline}. Registrations, tax, GST, audit and company compliance for businesses across India.</p>
          <ul className="mt-5 space-y-2 text-sm">
            <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0" />{SITE.address.join(", ")}</li>
            <li className="flex gap-2"><Phone className="size-4" /><a href={`tel:${SITE.phone.replace(/\s/g, "")}`} className="hover:text-white">{SITE.phone}</a></li>
            <li className="flex gap-2"><Mail className="size-4" /><a href={`mailto:${SITE.email}`} className="hover:text-white">{SITE.email}</a></li>
          </ul>
        </div>
        {used.slice(0, 2).map((c) => (
          <div key={c.code}>
            <h3 className="mb-3 text-sm font-semibold text-white">{c.name}</h3>
            <ul className="space-y-2 text-sm">
              {services.filter((s) => s.category_code === c.code).slice(0, 5).map((s) => (
                <li key={s.id}><Link href={`/services/${s.slug}`} className="hover:text-white">{s.name}</Link></li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <h3 className="mb-3 text-sm font-semibold text-white">Company</h3>
          <ul className="space-y-2 text-sm">
            <li><Link href="/services" className="hover:text-white">All services</Link></li>
            <li><Link href="/#about" className="hover:text-white">About us</Link></li>
            <li><Link href="/#leadership" className="hover:text-white">Leadership</Link></li>
            <li><Link href="/#clients" className="hover:text-white">Clients</Link></li>
            <li><Link href="/#contact" className="hover:text-white">Contact us</Link></li>
            <li><Link href="/login" className="hover:text-white">Client login</Link></li>
            <li><Link href="/login?next=/work" className="hover:text-white">Staff login</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs sm:px-6">
          <span>© {new Date().getFullYear()} {firmName}. All rights reserved.</span>
          <span className="flex gap-4"><span>Privacy policy</span><span>Terms of use</span><span>Refund policy</span></span>
        </div>
      </div>
    </footer>
  );
}
