import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanIp, forwardedIp, originHost, proxyHops } from "../src/lib/request";

test("originHost reads the host, and gives null for missing or unreadable origins", () => {
  assert.equal(originHost("https://norey.et"), "norey.et");
  assert.equal(originHost("http://127.0.0.1:3217"), "127.0.0.1:3217");
  assert.equal(originHost(null), null);
  assert.equal(originHost("null"), null); // sandboxed frames and some privacy settings send this
  assert.equal(originHost("not a url"), null);
});

test("cleanIp keeps only real addresses, without ports, brackets or zone ids", () => {
  assert.equal(cleanIp("196.188.1.1:51234"), "196.188.1.1");
  assert.equal(cleanIp("[2001:db8::1]:443"), "2001:db8::1");
  assert.equal(cleanIp("fe80::1%eth0"), "fe80::1");
  for (const junk of ["", "unknown", "1.2.3", "evil.example", "1.2.3.4, 5.6.7.8", null]) assert.equal(cleanIp(junk), null, String(junk));
});

test("proxyHops falls back to 1 for anything but a whole number 0-5", () => {
  assert.equal(proxyHops("2"), 2);
  assert.equal(proxyHops("0"), 0);
  for (const bad of [undefined, "", " ", "x", "1.5", "-1", "9"]) assert.equal(proxyHops(bad), 1, String(bad));
});

test("forwardedIp reads from the right and never trusts X-Real-IP", () => {
  const h = (xff?: string, extra: Record<string, string> = {}) => new Headers({ ...(xff === undefined ? {} : { "x-forwarded-for": xff }), ...extra });
  assert.equal(forwardedIp(h("9.9.9.9, 5.6.7.8"), 1), "5.6.7.8");
  assert.equal(forwardedIp(h("[2001:db8::1]:443"), 1), "2001:db8::1");
  assert.equal(forwardedIp(h(undefined, { "x-real-ip": "1.1.1.1" }), 1), "unknown");
  assert.equal(forwardedIp(h("5.6.7.8"), 0), "unknown");
});
