import { SurfaceTag } from "@/components/shared/surface-tag";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { publicCategories, publicServices, siteConfig } from "@/lib/server-api";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [cfg, services, categories] = await Promise.all([siteConfig(), publicServices(), publicCategories()]);
  return (
    <div data-surface="portal" className="flex min-h-dvh flex-col bg-background bg-canvas">
      <SurfaceTag surface="portal" />
      <SiteHeader firmName={cfg.firm_name} services={services} categories={categories} />
      <main className="flex-1">{children}</main>
      <SiteFooter firmName={cfg.firm_name} services={services} categories={categories} />
    </div>
  );
}
