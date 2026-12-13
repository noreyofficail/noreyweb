import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { BookLink } from "@/components/site/book-link";
import { Head, Photo, PhotoWall, Words } from "@/components/site/parts";
import { FaqSection, FinalSection, HowSection, KeepSection, PackagesSection, PeopleSection, PlannersSection, photoOf, wallPhotos } from "@/components/site/sections";
import { SiteShell } from "@/components/site/shell";
import { getSiteData, type Photo as PhotoData } from "@/lib/site-data";

/** the photo's stored width nearest 640 px (480 today): enough for one screen of the well, light on phones */
const midSrc = (ph: PhotoData) => {
  const sizes = ph.srcSet.split(",").map((part) => {
    const [url, w] = part.trim().split(/\s+/);
    return { url, w: parseInt(w, 10) || 0 };
  });
  const best = sizes.reduce<(typeof sizes)[number] | undefined>((a, x) => (!a || Math.abs(x.w - 640) < Math.abs(a.w - 640) ? x : a), undefined);
  return best?.url || ph.src;
};

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { content } = await getSiteData();
  return { title: content.site.metaTitle, description: content.site.metaDescription };
}

// Rendered whole on each request (from the cached site data), so the page works without
// JavaScript. A Suspense boundary here would stream the content in a hidden block that only
// JavaScript reveals. The database is never read at build time.
export const instant = false;

// The bar on top of the site is night, so the phone's browser bar matches.
export const viewport: Viewport = { themeColor: "#0f0f11" };

/** The acts of the opening scene, as the camera monitor lists them (decorative; the captions carry the words). */
const ACTS = ["On set", "Her mize", "His mize", "The venue", "Yours"];
/** The ribbon across the page under the opening scene (decorative). */
const RIBBON = ["Recorded at your wedding", "Two chairs", "Two mics", "Addis Ababa", "One episode", "In their words"];

export default async function Home() {
  await connection();
  const d = await getSiteData();
  const c = d.content;
  const P = photoOf(d);
  // The well's photo first, then the rest of the wedding's photos used on the site.
  const wPhotos = wallPhotos(d, [c.expand.photo]);

  return (
    <SiteShell d={d} current="/" crumbs={[]}>
      {/* A 3D film stage set up at a wedding (stage/stage-scene.ts): the section is pinned while the
          page scrolls, and the scroll moves the camera from shot to shot, a caption for each. Without
          JavaScript or WebGL, or when motion is reduced, it is the soft-focus photo with the words. */}
      <section data-light="" className="hero" id="top">
        <div className="hero__sticky">
          <div className="hero__bg">
            <Photo className="hero__img" photo={P(c.hero.photo)} sizes="100vw" eager />
          </div>
          <div className="hero__stage" aria-hidden="true" />
          {/* while the 3D stage loads (home.ts fills in how far it is) */}
          <div className="hero__load" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><circle className="hero__load-arc" cx="12" cy="12" r="10" pathLength={1} /></svg>
            <span>Setting the stage</span>
            <b>0%</b>
          </div>
          <div className="hero__frame" aria-hidden="true">
            <span className="hero__rec"><i />REC <b className="hero__tc">00:00:00</b></span>
          </div>
          {/* the camera monitor's read-outs over the scene (home.ts moves them with the scroll) */}
          <div className="hud" aria-hidden="true">
            <ol className="hud__acts">
              {ACTS.map((a, i) => <li key={a} className={i === 0 ? "is-on" : undefined}><span>{String(i + 1).padStart(2, "0")}</span>{a}</li>)}
            </ol>
            <div className="hud__gauge"><i /><b>In</b><b>Out</b></div>
            <div className="hud__read">
              <span className="hud__lbl">Rec time <em>Act 01 / {ACTS[0]}</em></span>
              <span className="hud__digits">
                {[0, 1, 2, 3, 4, 5].map((k) => (
                  <span key={k} className={k % 2 ? "roll roll--pair" : "roll"}>
                    <span className="roll__strip">{"0123456789".split("").map((n) => <span key={n}>{n}</span>)}</span>
                  </span>
                ))}
              </span>
            </div>
          </div>
          <div className="hero__copy">
            <h1 className="hero__title"><Head text={c.hero.title} /></h1>
            <p className="hero__tag">{c.hero.tag}</p>
            <p className="hero__intro">{c.hero.intro}</p>
            <div className="hero__ctas">
              <BookLink className="pill pill--gold" whatsapp={c.contact.whatsapp}>Check your date</BookLink>
              <a className="pill pill--ghost" href="/how-it-works">See how it works</a>
            </div>
          </div>
          <ol className="hero__shots">
            {c.hero.shots.map((sh, i) => (
              <li key={i} className={`hero__shot hero__shot--${["l", "r", "l", "end"][i] ?? "l"}`}>
                <p className="hero__shot-k" aria-hidden="true">Act {String(i + 2).padStart(2, "0")} / {ACTS[i + 1] ?? ""}</p>
                <p className="hero__shot-t"><Head text={sh.title} /></p>
                <p className="hero__shot-b">{sh.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* A ribbon across the page, two bands crossing, running in opposite directions (decorative). */}
      <div className="ribbon" aria-hidden="true" data-light>
        {["a", "b"].map((k) => (
          <div key={k} className={`ribbon__band ribbon__band--${k}`}>
            <div className="ribbon__run">
              {[0, 1].map((copy) => (
                <span key={copy} className="ribbon__set">
                  {RIBBON.map((t) => <span key={t}>{t}<i /></span>)}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* The photo well (stage/well-scene.ts): rings of the wedding's photos line a dark shaft that
          narrows to a pool of gold light; the scroll dives the camera down it and the words appear at
          the bottom. Without JavaScript or WebGL, or when motion is reduced, the photos are a tilted
          wall behind the words. The section is dark, so it has no data-light (the bar turns dark). */}
      <section className="well" aria-label={c.expand.text}>
        <div className="well__sticky">
          <PhotoWall photos={wPhotos} cols={4} cells={16} sizes="(min-width: 900px) 30vw, 45vw" drift />
          <div className="well__stage" aria-hidden="true" data-photos={JSON.stringify(wPhotos.map((ph) => ({ src: midSrc(ph), w: ph.width, h: ph.height })))} />
          <div className="well__shade" />
          <div className="well__text"><p><Head text={c.expand.text} /></p></div>
        </div>
      </section>

      {/* Things people said, on night. Each voice is the speaker's photo filling the screen: it starts as
          a hazy black and white print and develops into colour as their words light up; the next voice
          comes in with a focus pull. The photo is drawn three times from the same file (one download):
          a blurred wash behind everything, the sharp picture, and the hazy print over it that fades. */}
      <section className="voices" aria-label="Things people said">
        <div className="voices__sticky">
          {c.voices.items.map((v, i) => {
            // the photo covers a full-height box, so a wide photo needs more pixels than the screen's width
            const ph = P(v.photo);
            const tall = ph ? Math.ceil((ph.width / ph.height) * 100) : 0;
            const sizes = `(min-width: 900px) max(56vw, ${tall}vh), max(100vw, ${tall}vh)`;
            return (
            <figure className="voice" key={i}>
              <figcaption className="voice__who">
                <b>{v.who}</b>
                <span className="voice__live" aria-hidden="true"><i /><i /><i /><i /><i /></span>
              </figcaption>
              <div className="voice__pic" aria-hidden="true">
                {(["amb", "img", "haze"] as const).map((k) => (
                  <Photo key={k} className={`voice__${k}`} photo={ph} sizes={sizes} alt="" style={{ objectPosition: v.focus }} />
                ))}
              </div>
              <blockquote className="voice__q"><Words text={v.quote} className="w" quote /></blockquote>
            </figure>
            );
          })}
          <div className="voices__dots" aria-hidden="true">{c.voices.items.map((_, i) => <i key={i} />)}</div>
        </div>
      </section>

      <section data-light="" className="claim">
        <div className="wrap">
          <p><Words text={c.claim.first} className="w2" /></p>
          <p><Words text={c.claim.second} className="w2" /></p>
        </div>
      </section>

      <PeopleSection d={d} />
      <HowSection d={d} />
      <KeepSection d={d} />
      <PackagesSection d={d} />
      <PlannersSection d={d} />
      <FaqSection d={d} />
      <FinalSection d={d} />
    </SiteShell>
  );
}
