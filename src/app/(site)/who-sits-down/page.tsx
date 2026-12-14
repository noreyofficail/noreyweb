import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { FinalSection, PeopleSection } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "Who sits down · Norey Wedding Podcast",
  description: "The people who know you best, and the questions we ask them.",
};

// Rendered whole on each request so it works without JavaScript (see the home page).
export const instant = false;
export const viewport: Viewport = { themeColor: "#f8f3e8" };

export default async function WhoSitsDownPage() {
  await connection();
  const d = await getSiteData();
  return (
    <SiteShell d={d} current="/who-sits-down" crumbs={["Who sits down"]} title="Who sits down">
      <PeopleSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
