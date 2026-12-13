// Small pure helpers for reading requests. No database, so they are unit-tested directly.
import { isIP } from "node:net";

/** The host named by an Origin header, or null when it is missing or unreadable (e.g. "null"). */
export function originHost(origin: string | null): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/**
 * An address as a proxy wrote it, reduced to the bare IP: "[2001:db8::1]:443" and "1.2.3.4:5678"
 * lose the port, a zone id is dropped. Anything that is not an IP gives null.
 */
export function cleanIp(raw: string | null | undefined): string | null {
  let s = (raw ?? "").trim();
  const bracketed = s.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) s = bracketed[1];
  else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(s)) s = s.slice(0, s.lastIndexOf(":"));
  s = s.split("%")[0];
  return isIP(s) ? s : null;
}

/** TRUSTED_PROXY_HOPS as a whole number 0–5; anything else (empty, a typo) means the default, 1. */
export function proxyHops(raw: string | undefined): number {
  const n = Number(raw);
  return raw?.trim() && Number.isInteger(n) && n >= 0 && n <= 5 ? n : 1;
}

/**
 * The visitor's IP: `hops` entries from the right of X-Forwarded-For, where the proxies we trust put
 * the address they saw (a visitor can only add entries to the left). Without a usable address the
 * answer is "unknown", never a header the visitor controls.
 */
export function forwardedIp(headers: Headers, hops: number): string {
  const chain = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const picked = hops > 0 && chain.length > 0 ? chain[Math.max(0, chain.length - hops)] : null;
  return cleanIp(picked) ?? "unknown";
}
