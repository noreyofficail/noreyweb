import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { FaqSection, FinalSection } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData } from "@/lib/site-data";

export const metadata: Metadata = {
  title: "Questions · Norey Wedding Podcast",
  description: "Answers to common questions about a Norey wedding podcast.",
};

// Rendered whole on each request so it works without JavaScript (see the home page).
export const instant = false;
export const viewport: Viewport = { themeColor: "#f8f3e8" };

export default async function QuestionsPage() {
  await connection();
  const d = await getSiteData();
  return (
    <SiteShell d={d} current="/questions" crumbs={["Questions"]} title="Questions">
      <FaqSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
