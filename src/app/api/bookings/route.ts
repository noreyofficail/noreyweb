import { originHost } from "@/lib/request";
import { apiUrl, proxySecret, visitorIp } from "@/lib/server-env";

const json = (status: number, body: unknown) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** The body as text, or null once it passes `max` bytes (reading stops there). */
async function readCapped(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * The booking form posts here; the request goes on to the API with the visitor's address (for its
 * rate limit), vouched for by the shared secret. The API's answer comes back as it is.
 */
export async function POST(req: Request) {
  // Only accept requests made by this site's own pages.
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && originHost(origin) !== host) return json(403, { message: "Not allowed." });

  // A real booking is about 1 KB. Read at most 16 KB, also when the sender doesn't say the size.
  const body = await readCapped(req, 16_000);
  if (body === null) return json(413, { message: "Please check the details." });
  try {
    const r = await fetch(`${apiUrl()}/v1/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${proxySecret()}`, "X-Visitor-IP": visitorIp(req.headers) },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    return json(r.status, await r.json());
  } catch (e) {
    // Timed out: the API may still have saved it, so don't invite a second copy.
    if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError"))
      return json(504, { message: "We didn't get an answer in time. Your request may have arrived: please send it on WhatsApp too, so we're sure to see it." });
    return json(502, { message: "We could not send your request. Please try again in a moment." });
  }
}
