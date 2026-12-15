import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { BookLink } from "@/components/site/book-link";
import { Head, Photo } from "@/components/site/parts";
import { AudiencesSection, FinalSection, PackRow, photoOf, StorySection } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData } from "@/lib/site-data";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { content } = await getSiteData();
  return { title: content.site.metaTitle, description: content.site.metaDescription };
}

// Rendered whole on each request (from the cached site data), so the page works without
// JavaScript. A Suspense boundary here would stream the content in a hidden block that only
// JavaScript reveals. The database is never read at build time.
export const instant = false;

// The bar on top of the home page is white (the hero is), so the phone's browser bar matches.
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function Home() {
  await connection();
  const d = await getSiteData();
  const c = d.content;
  const P = photoOf(d);

  return (
    <SiteShell d={d} current="/" crumbs={[]}>
      {/* The couple's photo, blurred, behind the big centred heading (site.css .hero). The 3D mic scene
          that used to run here is off: without .hero__stage, home.ts never loads it. */}
      <section data-light="" className="hero hero--flat" id="top">
        <div className="hero__sticky">
          <div className="hero__bg">
            <Photo className="hero__img" photo={P(c.hero.photo)} sizes="100vw" eager />
          </div>
          <div className="hero__copy">
            <h1 className="hero__title"><Head text={c.hero.title} /></h1>
            <p className="hero__tag">{c.hero.tag}</p>
            <div className="hero__ctas">
              <BookLink className="pill pill--gold" whatsapp={c.contact.whatsapp}>Check your date</BookLink>
            </div>
          </div>
        </div>
      </section>

      {/* After the hero: what Norey is, the three packages, who it is for, and the way to book
          (the rest has its own pages). The two photo sections follow noreypodcast.vercel.app's home. */}
      <StorySection d={d} />
      <PackRow d={d} />
      <AudiencesSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
