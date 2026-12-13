import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { FinalSection, HowSection, KeepSection } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "How it works · Norey Wedding Podcast",
  description: "How a Norey wedding podcast works, and what you keep afterwards.",
};

// Rendered whole on each request so it works without JavaScript (see the home page).
export const instant = false;
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function HowItWorksPage() {
  await connection();
  const d = await getSiteData();
  return (
    <SiteShell d={d} current="/how-it-works" crumbs={["How it works"]} title="How it works">
      <HowSection d={d} />
      <KeepSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
