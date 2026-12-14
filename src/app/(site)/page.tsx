import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { BookLink } from "@/components/site/book-link";
import { Head, Photo } from "@/components/site/parts";
import { FinalSection, PackRow, photoOf, wallPhotos } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData, type Photo as PhotoData } from "@/lib/site-data";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { content } = await getSiteData();
  return { title: content.site.metaTitle, description: content.site.metaDescription };
}

// Rendered whole on each request (from the cached site data), so the page works without
// JavaScript. A Suspense boundary here would stream the content in a hidden block that only
// JavaScript reveals. The database is never read at build time.
export const instant = false;

// The bar on top of the home page is ivory (the hero is), so the phone's browser bar matches.
export const viewport: Viewport = { themeColor: "#f8f3e8" };

export default async function Home() {
  await connection();
  const d = await getSiteData();
  const c = d.content;
  const P = photoOf(d);
  // Through the ring at the end of the opening scene: the ring exchange (the gallery's middle photo), which
  // then settles into a strip with four of the people who sit down (two either side).
  // The main photo stays in the middle however many there are: the shorter side is padded with gaps.
  const ringPhotos = wallPhotos(d, [c.keep.gallery.photos[1]]).slice(0, 5);
  const ringSide = ringPhotos.slice(1);
  const ringLeft = ringSide.slice(0, Math.ceil(ringSide.length / 2));
  const ringRight = ringSide.slice(ringLeft.length);
  const ringStrip: (PhotoData | null)[] = ringPhotos.length
    ? [...ringLeft, ringPhotos[0], ...ringRight, ...Array<null>(ringLeft.length - ringRight.length).fill(null)]
    : [];

  return (
    <SiteShell d={d} current="/" crumbs={[]}>
      {/* One microphone in 3D, the Norey mic, on the page's ivory (stage/mic-scene.ts): the section is
          pinned while the page scrolls, and the scroll moves the camera from shot to shot, a caption for
          each. Without JavaScript or WebGL, or when motion is reduced, it is the soft-focus photo with the words. */}
      <section data-light="" className="hero" id="top">
        <div className="hero__sticky">
          <div className="hero__bg">
            <Photo className="hero__img" photo={P(c.hero.photo)} sizes="100vw" eager />
          </div>
          <div className="hero__stage" aria-hidden="true">
            {/* the wedding seen through the ring the camera flies through (site.css .hero__thru, home.ts) */}
            <div className="hero__thru">
              <div className="hero__thru-row">
                {/* no src until home.ts asks for them, on the way to the ring (never at page load) */}
                {ringStrip.map((ph, i) =>
                  ph ? (
                    // eslint-disable-next-line @next/next/no-img-element -- photos are already resized to WebP widths on upload
                    <img
                      key={i}
                      alt=""
                      className={ph === ringPhotos[0] ? "is-main" : undefined}
                      data-src={ph.src}
                      data-srcset={ph.srcSet}
                      data-sizes={ph === ringPhotos[0] ? "(max-aspect-ratio: 1/1) 135vh, 100vw" : "(min-width: 900px) 18vw, 52vw"}
                      width={ph.width}
                      height={ph.height}
                      decoding="async"
                    />
                  ) : (
                    <i key={i} className="hero__thru-gap" />
                  ),
                )}
              </div>
            </div>
          </div>
          {/* while the 3D stage loads (home.ts fills in how far it is) */}
          <div className="hero__load" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><circle className="hero__load-arc" cx="12" cy="12" r="10" pathLength={1} /></svg>
            <span>Setting up the mic</span>
            <b>0%</b>
          </div>
          <div className="hero__frame" aria-hidden="true">
            <span className="hero__rec"><i />REC <b className="hero__tc">00:00:00</b></span>
          </div>
          <div className="hero__copy">
            <h1 className="hero__title"><Head text={c.hero.title} /></h1>
            <p className="hero__tag">{c.hero.tag}</p>
            <div className="hero__ctas">
              <BookLink className="pill pill--gold" whatsapp={c.contact.whatsapp}>Check your date</BookLink>
            </div>
          </div>
          {/* one big line a shot (the rest of the story is on How it works) */}
          <ol className="hero__shots">
            {c.hero.shots.map((sh, i) => (
              <li key={i} className={`hero__shot hero__shot--${["l", "r", "l", "end"][i] ?? "l"}`}>
                <p className="hero__shot-t"><Head text={sh.title} /></p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* After the story, only the three packages and the way to book: everything else has its own page */}
      <PackRow d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
