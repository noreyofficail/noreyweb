import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { AllContent } from "./content";
import type { PackageFacts } from "./packages";
import { apiUrl } from "./server-env";

export const SITE_TAG = "site";

/* The API's contract (backend src/services/site-data.ts keeps the same types). */
export type Photo = { src: string; srcSet: string; width: number; height: number; alt: string };
export type SitePackage = PackageFacts & { id: string; line: string; glance: string; filmLine: string; photo: Photo | null };
export type SiteData = { content: AllContent; packages: SitePackage[]; photos: Record<string, Photo> };

/**
 * Everything the public pages show, read from the API once and kept in this process's memory until
 * a refresh is asked for (POST /api/revalidate), for at most 30 days (cacheLife "max"). A restart
 * starts empty. A failed read is not kept, so the next visit tries again.
 */
export async function getSiteData(): Promise<SiteData> {
  "use cache";
  cacheTag(SITE_TAG);
  cacheLife("max");

  const r = await fetch(`${apiUrl()}/v1/site`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`The API answered ${r.status} for /v1/site`);
  return (await r.json()) as SiteData;
}
