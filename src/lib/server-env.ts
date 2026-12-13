import "server-only";
import { forwardedIp, proxyHops } from "./request";

/* Settings read on the server at run time (not baked into the build), so one image serves any address. */

const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

/** The Norey API, e.g. https://norey-api.app.aletcloud.com (no trailing slash). */
export const apiUrl = () => need("API_URL").replace(/\/+$/, "");

/** Shared with the API: lets it trust the visitor address this server forwards with a booking. */
export const proxySecret = () => need("WEB_PROXY_SECRET");

/** Whoever asks for a refresh of the site's cache (the admin later, or a manual curl) must send this. */
export const revalidateSecret = () => need("REVALIDATE_SECRET");

/**
 * The visitor's IP. AletCloud's router appends the address it saw to X-Forwarded-For (and Next
 * fills it with the socket's address when it is missing), so it is read TRUSTED_PROXY_HOPS entries
 * from the right (default 1).
 */
export const visitorIp = (headers: Headers): string => forwardedIp(headers, proxyHops(process.env.TRUSTED_PROXY_HOPS));
