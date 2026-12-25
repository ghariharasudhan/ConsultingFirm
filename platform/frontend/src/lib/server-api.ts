import "server-only";
import type { Category, ServiceCard, ServiceDetail } from "@/lib/types";

/**
 * Server-side reads for the public website, so pages are rendered with real
 * content for visitors and search engines. Cached and refreshed every 5 minutes.
 */
const API = process.env.API_PROXY_TARGET ?? "http://localhost:8000";

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API}/api/v1${path}`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // backend unreachable: pages render without catalog data rather than failing
  }
}

export const publicServices = async () => (await get<ServiceCard[]>("/public/catalog/services")) ?? [];
export const publicCategories = async () => (await get<Category[]>("/public/catalog/categories")) ?? [];
export const publicService = (slug: string) => get<ServiceDetail>(`/public/catalog/services/${encodeURIComponent(slug)}`);
export const siteConfig = async () =>
  (await get<{ firm_name: string }>("/auth/config")) ?? { firm_name: "BRR Consultancy" };
