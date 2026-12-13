import { apiUrl } from "@/lib/server-env";

// Public: returns only the days that cannot be requested (asked of the API, never cached).
export async function GET(req: Request) {
  const month = new URL(req.url).searchParams.get("month") ?? "";
  try {
    const r = await fetch(`${apiUrl()}/v1/availability?month=${encodeURIComponent(month)}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return Response.json(await r.json(), { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ message: "The calendar could not be loaded. Please try again." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
