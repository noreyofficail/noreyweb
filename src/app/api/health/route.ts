/** For the host's health check: answers without calling the API, so an API outage doesn't restart the site. */
export function GET() {
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
