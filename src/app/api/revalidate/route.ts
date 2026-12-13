import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { SITE_TAG } from "@/lib/site-data";
import { revalidateSecret } from "@/lib/server-env";

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * The admin (later) or a manual curl calls this (Authorization: Bearer REVALIDATE_SECRET) after a change. "max" marks the
 * data stale: the next visit still gets the old copy at once while the new one is fetched, so an API
 * that is down at that moment doesn't take the pages down with it.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !same(auth.slice(7), revalidateSecret())) return Response.json({ message: "Not allowed." }, { status: 401 });
  revalidateTag(SITE_TAG, "max");
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
