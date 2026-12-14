import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { FinalSection, PackagesSection } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "Packages · Norey Wedding Podcast",
  description: "Norey wedding podcast packages and prices, side by side.",
};

// Rendered whole on each request so it works without JavaScript (see the home page).
export const instant = false;
export const viewport: Viewport = { themeColor: "#f8f3e8" };

export default async function PackagesPage() {
  await connection();
  const d = await getSiteData();
  return (
    <SiteShell d={d} current="/packages" crumbs={["Packages"]} title="Packages">
      <PackagesSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
