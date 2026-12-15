import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { FinalSection, PlannersSection } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "For planners · Norey Wedding Podcast",
  description: "Working with Norey as a wedding planner.",
};

// Rendered whole on each request so it works without JavaScript (see the home page).
export const instant = false;
// This page opens on a dark photo band, so the phone's browser bar is dark here.
export const viewport: Viewport = { themeColor: "#292929" };

export default async function PlannersPage() {
  await connection();
  const d = await getSiteData();
  return (
    <SiteShell d={d} current="/planners" crumbs={["For planners"]} title="For planners" light={false}>
      <PlannersSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
