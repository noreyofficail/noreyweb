import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Footer, SiteMenu, SiteNav } from "@/components/site/chrome";
import { PackageBehaviour } from "@/components/site/behaviour";
import { Ic, Mark, Photo, Rig } from "@/components/site/parts";
import { afterText, birr, dayText, included, notIncluded, stats } from "@/lib/packages";
import { getSiteData } from "@/lib/site-data";

export async function generateMetadata({ params }: PageProps<"/packages/[slug]">): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const { packages } = await getSiteData();
  const p = packages.find((x) => x.slug === slug);
  if (!p) return { title: "Package not found · Norey" };
  return {
    title: `${p.name} · Norey Wedding Podcast`,
    description: `${p.name}: ${p.line} ${birr(p.priceBirr)} birr. A wedding podcast package by Norey, Addis Ababa.`,
  };
}

// Rendered whole on each request so it works without JavaScript (see the home page).
export const instant = false;

export default async function PackagePage({ params }: PageProps<"/packages/[slug]">) {
  await connection();
  const { slug } = await params;
  const { content: c, packages } = await getSiteData();
  const p = packages.find((x) => x.slug === slug);
  if (!p) notFound();

  const book = `/?book=${p.slug}`;
  const not = notIncluded(p, packages);

  return (
    <>
      <SiteNav current={`/packages/${p.slug}`} cta={<a className="pill pill--gold pill--xs" href={book}>Book {p.name}</a>} />
      <SiteMenu current={`/packages/${p.slug}`} cta={<a className="pill pill--gold" href={book}>Book {p.name}</a>} />

      <main id="main">

        <section className="phero" id="top">
          <p className="phero__eyebrow">Norey package{p.isPick && <span className="phero__pick">Most chosen</span>}</p>
          <h1 className="phero__name"><span style={{ viewTransitionName: `pkg-${p.slug}` }}>{p.name}</span></h1>
          <p className="phero__tag">{p.line}</p>
          <p className="phero__price">{birr(p.priceBirr)} birr</p>
          <div className="phero__ctas">
            <a className="pill pill--gold" href={book}>Book {p.name}</a>
            <a className="pill pill--ghost" href="#included">What is included</a>
          </div>
          <div className="phero__rig">
            <div className="rig" aria-hidden="true"><Rig cameras={p.cameras} gimbal={p.gimbal} id="hero" /></div>
          </div>
          <p className="phero__cap">Where the cameras sit: two chairs, one table, your people.</p>
        </section>

        <section className="stats">
          <div className="wrap head">
            <p className="eyebrow">{p.name} at a glance</p>
            <h2 className="sec-title">{p.glance}</h2>
          </div>
          <div className="wrap stats__row">
            {stats(p).map((s, i) => (
              <div className="stat" key={i}>
                {/* The number counts up on screen; screen readers hear the final value (review r11 #11). */}
                <p className="stat__num" aria-label={`${s.pre}${s.num}${s.rest} ${s.unit}`}>
                  <span aria-hidden="true">
                    <span className="stat__pre">{s.pre}</span>
                    <span data-count={s.num}>{s.num}</span>
                    {s.rest}
                    <small>{s.unit}</small>
                  </span>
                </p>
                <p className="stat__label">{s.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="pfilm" aria-label={p.filmLine}>
          <div className="pfilm__sticky">
            <div className="pfilm__media">
              <Photo photo={p.photo} sizes="100vw" />
              <div className="pfilm__shade" />
            </div>
            <p className="pfilm__text">{p.filmLine}</p>
          </div>
        </section>

        <section data-light="" className="incl" id="included">
          <div className="wrap head">
            <p className="eyebrow">What is included</p>
            <h2 className="sec-title">Everything in {p.name}.</h2>
          </div>
          <div className="wrap">
            <ul className="incl__grid">
              {included(p).map((it) => (
                <li className="incl__item" key={it.icon}>
                  <Ic name={it.icon} />
                  <b>{it.title}</b>
                  <span>{it.sub}</span>
                </li>
              ))}
            </ul>
            <p className="incl__not">
              {not.text}{" "}
              {not.see && <a className="textlink" href={`/packages/${not.see.slug}`}>See {not.see.name}</a>}
            </p>
          </div>
        </section>

        <section data-light="" className="pday" id="day">
          <div className="wrap head">
            <p className="eyebrow">Your day with {p.name}</p>
            <h2 className="sec-title">Three steps. One story.</h2>
          </div>
          <ol className="wrap pday__list">
            <li className="pday__step"><span className="pday__dot" aria-hidden="true" /><p className="pday__when">Before the wedding</p><h3>We plan it together.</h3><p>A call to choose who sits down and what they are asked. Some questions can stay a surprise.</p></li>
            <li className="pday__step"><span className="pday__dot" aria-hidden="true" /><p className="pday__when">On the day</p><h3>Your people sit down.</h3><p>{dayText(p)}</p></li>
            <li className="pday__step"><span className="pday__dot" aria-hidden="true" /><p className="pday__when">After</p><h3>You keep it forever.</h3><p>{afterText(p)}</p></li>
          </ol>
        </section>

        <section data-light="" className="lineup" id="lineup">
          <div className="wrap head">
            <p className="eyebrow">Compare</p>
            <h2 className="sec-title">Which Norey is right for you?</h2>
            <a className="textlink" href="/packages#compare">See the full comparison</a>
          </div>
          <div className="wrap lineup__row">
            {packages.map((q) => {
              const here = q.slug === p.slug;
              return (
                <article className={`mini${here ? " mini--here" : ""}`} key={q.slug} aria-current={here ? "page" : undefined}>
                  <div className="mini__art"><div className="rig" aria-hidden="true"><Rig cameras={q.cameras} gimbal={q.gimbal} id={`mini-${q.slug}`} /></div></div>
                  <p className="mini__tag">{here ? "You are viewing" : q.isPick ? "Most chosen" : ""}</p>
                  <h3>{q.name}</h3>
                  <p className="mini__line">{q.line}</p>
                  <p className="mini__price">{birr(q.priceBirr)} birr</p>
                  <div className="mini__cta">
                    <a className="pill pill--gold pill--sm" href={`/?book=${q.slug}`} aria-label={`Book ${q.name}`}>Book</a>
                    {!here && <a className="textlink" href={`/packages/${q.slug}`} aria-label={`Learn more about ${q.name}`}>Learn more</a>}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section data-light="" className="final">
          <span className="final__mark" data-mark="" data-draw=""><Mark /></span>
          <h2>Make {p.name} part of your day.</h2>
          <p>Check your date and we will reply on WhatsApp or by phone.</p>
          <a className="pill pill--gold" href={book}>Book {p.name}</a>
        </section>
      </main>

      <Footer home="/" crumbs={["Packages", p.name]} content={c} packages={packages} />
      <PackageBehaviour />
    </>
  );
}
