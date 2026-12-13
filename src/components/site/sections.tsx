/* The home page's sections. The pages that show one section on their own (How it works,
   Packages, ...) use the same components, so a change in the admin shows everywhere. */
import { birr, compareRows, fillTokens } from "@/lib/packages";
import type { SiteData } from "@/lib/site-data";
import { BookLink } from "./book-link";
import { Head, Ic, Mark, Photo, PhotoWall, Rig } from "./parts";

/** Looks up a photo by media id. */
export const photoOf = (d: SiteData) => (id: string | null) => (id ? d.photos[id] : null);

/** The site's own photos for a photo wall: the ones named first, then the people, the steps and the gallery, each once. */
export const wallPhotos = (d: SiteData, first: (string | null)[]) => {
  const c = d.content;
  const ids = [...first, ...c.people.cards.map((p) => p.photo), ...c.how.steps.map((s) => s.photo), ...c.keep.gallery.photos];
  const seen = new Set<string>();
  return ids.flatMap((id) => {
    const p = id && !seen.has(id) ? d.photos[id] : null;
    if (!id || !p) return [];
    seen.add(id);
    return [p];
  });
};

// Bar heights for the episode player's waveform (decorative).
const WAVE = Array.from({ length: 42 }, (_, k) => Math.max(14, Math.round(22 + 78 * Math.abs(Math.sin(k * 0.58) * Math.cos(k * 0.21)))));

export function PeopleSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  const P = photoOf(d);
  return (
    <>
    <section data-light="" className="people" id="people">
      <div className="wrap head">
        <p className="eyebrow">{c.people.eyebrow}</p>
        <h2 className="sec-title"><Head text={c.people.title} /></h2>
        <p className="sec-sub">{c.people.sub}</p>
      </div>
      {/* The same cards in four layouts the visitor picks: a tilted wall of photos, a turning ring, a flat
          carousel or a playful grid. Without JavaScript only the grid shows, and the picker stays hidden. */}
      <div className="who-modes" role="group" aria-label="Choose a layout">
        <button className="who-mode" type="button" data-mode="wall" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-20 12 12)"><rect x="4" y="4" width="7" height="7" rx="1.4" /><rect x="13" y="4" width="7" height="7" rx="1.4" /><rect x="4" y="13" width="7" height="7" rx="1.4" /><rect x="13" y="13" width="7" height="7" rx="1.4" /></g></svg>Wall
        </button>
        <button className="who-mode" type="button" data-mode="ring" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="9" ry="4.5" /><rect x="9.5" y="11" width="5" height="7" rx="1.2" /></svg>Ring
        </button>
        <button className="who-mode" type="button" data-mode="flat" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="5" width="8" height="14" rx="1.6" /><rect x="2" y="8" width="4" height="8" rx="1.2" /><rect x="18" y="8" width="4" height="8" rx="1.2" /></svg>Flat
        </button>
        <button className="who-mode" type="button" data-mode="grid" aria-pressed="true">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="11" height="11" rx="1.6" /><rect x="16" y="3" width="5" height="5" rx="1.2" /><rect x="16" y="10" width="5" height="11" rx="1.2" /><rect x="3" y="16" width="11" height="5" rx="1.2" /></svg>Grid
        </button>
      </div>
      <div className="who-view">
      <ul className="who" role="list" data-layout="grid">
        {c.people.cards.map((p, i) => (
          <li className="who__card" key={i} style={{ "--i": i } as React.CSSProperties}>
            <figure>
              <Photo photo={P(p.photo)} sizes="(min-width: 900px) 520px, 50vw" alt="" />
              <figcaption>
                <b className="who__name"><span className="who__live" aria-hidden="true"><i /><i /><i /><i /></span>{p.who}</b>
                <q className="who__q">{p.question}</q>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {/* Wall layout: the person talking, in large type beside the wall. The same words are on the cards. */}
      <div className="who-now" aria-hidden="true">
        <div className="who-now__in">
          <b className="who-now__name"><span className="who__live"><i /><i /><i /><i /></span><span className="who-now__who" /></b>
          <q className="who-now__q" />
          <p className="who-now__hint">Tap any photo to hear from someone else.</p>
        </div>
      </div>
      </div>
      <div className="who-ctl">
        <button className="who-step" type="button" data-step="-1" aria-label="Previous person">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg>
        </button>
        <button className="who-pause" type="button" aria-pressed="false">
          <svg className="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5h3v14h-3zM13.5 5h3v14h-3z" /></svg>
          <svg className="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z" /></svg>
          <span className="who-pause__label">Pause</span>
        </button>
        <button className="who-step" type="button" data-step="1" aria-label="Next person">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>
        </button>
      </div>
    </section>
    </>
  );
}

export function HowSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  const P = photoOf(d);
  const t = (text: string) => fillTokens(text, d.packages);
  return (
    <>
    {/* How it works: a timeline on night. A gold sound wave joins the steps and draws itself as you scroll. */}
    <section className="how" id="how">
      <div className="wrap head how__head">
        <p className="eyebrow">{c.how.eyebrow}</p>
        <h2 className="sec-title"><Head text={c.how.title} /></h2>
      </div>
      <ol className="how__steps" style={{ "--n": c.how.steps.length } as React.CSSProperties}>
        {c.how.steps.map((s, i) => (
          <li className="hstep" key={i}>
            <div className="hstep__rail" aria-hidden="true">
              <span className="hstep__node">{i + 1}</span>
              {i < c.how.steps.length - 1 && (
                <>
                  <svg className="hstep__wave hstep__wave--h" viewBox="0 0 100 20" preserveAspectRatio="none"><path className="track" d="M0 10C6.25 0 12.5 0 18.75 10S31.25 20 37.5 10S50 0 56.25 10S68.75 20 75 10S87.5 0 100 10" /><path className="ink" d="M0 10C6.25 0 12.5 0 18.75 10S31.25 20 37.5 10S50 0 56.25 10S68.75 20 75 10S87.5 0 100 10" /></svg>
                  <svg className="hstep__wave hstep__wave--v" viewBox="0 0 20 100" preserveAspectRatio="none"><path className="track" d="M10 0C0 6.25 0 12.5 10 18.75S20 31.25 10 37.5S0 50 10 56.25S20 68.75 10 75S0 87.5 10 100" /><path className="ink" d="M10 0C0 6.25 0 12.5 10 18.75S20 31.25 10 37.5S0 50 10 56.25S20 68.75 10 75S0 87.5 10 100" /></svg>
                </>
              )}
            </div>
            <div className="hstep__pic"><Photo photo={P(s.photo)} sizes="(min-width: 900px) 300px, 80vw" alt="" /></div>
            <div className="hstep__txt"><h3><span className="sr-only">Step {i + 1}: </span>{s.title}</h3><p>{t(s.body)}</p></div>
          </li>
        ))}
      </ol>
    </section>
    </>
  );
}

export function KeepSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  const P = photoOf(d);
  const t = (text: string) => fillTokens(text, d.packages);
  // Captions for the phone in "Short clips": one sentence at a time from a spoken quote.
  const capSource = (c.voices.items[1] ?? c.voices.items[0])?.quote ?? "";
  const caps = capSource.split(/(?<=[.!?])\s+/).filter(Boolean).map((line) => `“${line}”`);
  return (
    <>
    <section data-light="" className="get" id="keep">
      <div className="wrap head">
        <p className="eyebrow">{c.keep.eyebrow}</p>
        <h2 className="sec-title"><Head text={c.keep.title} /></h2>
      </div>
      <div className="tiles">
        <article className="tile tile--episode tile--dark tile--wide">
          <h3>{c.keep.episode.title}</h3>
          <p>{t(c.keep.episode.body)}</p>
          <div className="tile__links">
            <BookLink className="pill pill--gold pill--sm" whatsapp={d.content.contact.whatsapp}>Check your date</BookLink>
            <a className="pill pill--ghost pill--sm" href="/packages">See packages</a>
          </div>
          <div className="ep">
            <Photo photo={P(c.keep.episode.photo)} sizes="(min-width: 900px) 720px, 100vw" alt="" />
            <div className="ep__bar">
              <span className="ep__play" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4 2v12l10-6z" /></svg></span>
              <span className="ep__wave" aria-hidden="true">
                {WAVE.map((h, k) => <i key={k} className={k < 15 ? "on" : undefined} style={{ height: `${h}%`, "--d": (k * 0.11).toFixed(2) } as React.CSSProperties} />)}
              </span>
              <span className="ep__time" aria-hidden="true">12:48</span>
            </div>
          </div>
        </article>
        <article className="tile tile--clips tile--mist">
          <h3>{c.keep.clips.title}</h3>
          <p>{t(c.keep.clips.body)}</p>
          <div className="phone">
            <Photo photo={P(c.keep.clips.photo)} sizes="240px" alt="" />
            <span className="phone__cap" aria-hidden="true" data-caps={JSON.stringify(caps)}>{caps[0]}</span>
          </div>
        </article>
        <article className="tile tile--sound tile--dark">
          <h3>{c.keep.sound.title}</h3>
          <p>{t(c.keep.sound.body)}</p>
          <div className="bars" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>
        </article>
        <article className="tile tile--gallery tile--mist">
          <h3>{c.keep.gallery.title}</h3>
          <p>{t(c.keep.gallery.body)}</p>
          {/* the gallery as a small tilted wall of the wedding's photos, sliding slowly */}
          <div className="tile__wall">
            <PhotoWall photos={wallPhotos(d, c.keep.gallery.photos)} cols={6} cells={24} sizes="120px" drift />
          </div>
        </article>
        <article className="tile tile--drive tile--dark">
          <h3>{c.keep.drive.title}</h3>
          <p>{t(c.keep.drive.body)}</p>
          <div className="tile__links"><a className="pill pill--ghost pill--sm" href="/packages#compare">Compare packages</a></div>
          <div className="drive" aria-hidden="true"><span className="drive__plug" /><span className="drive__body">{c.keep.drive.sampleNames}</span></div>
        </article>
      </div>
    </section>
    </>
  );
}

export function PackagesSection({ d }: { d: SiteData }) {
  const { content: c, packages } = d;
  const t = (text: string) => fillTokens(text, d.packages);
  const rows = compareRows(d.packages);
  return (
    <>
    <section data-light="" className="packs" id="packages">
      <div className="wrap head packs__head">
        <p className="eyebrow">{c.packagesSection.eyebrow}</p>
        <h2 className="sec-title"><Head text={c.packagesSection.title} /></h2>
        <a className="textlink" href="#compare">Compare packages</a>
      </div>
      <div className="plans">
        {packages.map((p) => (
          <article className={`plan${p.isPick ? " plan--pick" : ""}`} key={p.slug}>
            <div className="plan__art" {...(p.isPick ? { "data-dark": "" } : {})}>
              <div className="rig" aria-hidden="true"><Rig cameras={p.cameras} gimbal={p.gimbal} id={`plan-${p.slug}`} /></div>
            </div>
            <p className="plan__tag">{p.isPick ? "Most chosen" : ""}</p>
            <h3><span className="plan__name" style={{ viewTransitionName: `pkg-${p.slug}` }}>{p.name}</span></h3>
            <p className="plan__line">{p.line}</p>
            <p className="plan__price">{birr(p.priceBirr)} birr</p>
            <div className="plan__cta">
              <BookLink className="pill pill--gold pill--sm" whatsapp={d.content.contact.whatsapp} pack={p.slug} packName={p.name} label={`Book ${p.name}`}>Book</BookLink>
              <a className="textlink" href={`/packages/${p.slug}`} aria-label={`Learn more about ${p.name}`}>Learn more</a>
            </div>
          </article>
        ))}
      </div>
      <div className="wrap plans__nav">
        <button className="paddle" type="button" data-pdir="-1" aria-label="Previous package"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg></button>
        <button className="paddle" type="button" data-pdir="1" aria-label="Next package"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg></button>
      </div>

      <div className="wrap compare" id="compare">
        <h3 className="compare__title">Compare packages.</h3>
        <table className="compare__table">
          <caption className="sr-only">What each package includes</caption>
          <thead>
            <tr>
              <td className="rl" />
              {packages.map((p) => <th scope="col" key={p.slug}>{p.name}<small>{birr(p.priceBirr)} birr</small></th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="rl"><span className="sr-only">{r.label}</span></th>
                {r.cells.map((cell, i) => (
                  <td key={i}>
                    {cell === null ? (
                      <><span className="none" aria-hidden="true">—</span><span className="sr-only">Not included</span></>
                    ) : (
                      <>
                        {cell.count ? (
                          <span className="ic-row">{Array.from({ length: cell.count }, (_, k) => <Ic key={k} name="cam" />)}</span>
                        ) : (
                          cell.icon && <Ic name={cell.icon} />
                        )}
                        <b>{cell.title}</b>
                        {cell.sub && <span>{cell.sub}</span>}
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="packs__note">{t(c.packagesSection.note)}</p>
      </div>
    </section>
    </>
  );
}

export function PlannersSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  return (
    <>
    <section className="planners" id="planners">
      {/* behind the words: a tilted wall of the site's photos (it still moves a little as you scroll) */}
      <PhotoWall photos={wallPhotos(d, [c.planners.photo])} cols={8} cells={80} sizes="220px" />
      <div className="wrap head">
        <p className="eyebrow">{c.planners.eyebrow}</p>
        <h2 className="sec-title"><Head text={c.planners.title} /></h2>
        <p className="sec-sub">{c.planners.sub}</p>
        <ul className="perks">
          {c.planners.perks.map((p, i) => <li key={i}><b>{p.lead}</b> {p.rest}</li>)}
        </ul>
        <BookLink className="pill pill--light" whatsapp={c.contact.whatsapp} planner>{c.planners.button}</BookLink>
      </div>
    </section>
    </>
  );
}

export function FaqSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  const t = (text: string) => fillTokens(text, d.packages);
  return (
    <>
    <section data-light="" className="faq" id="faq">
      <div className="wrap faq__in">
        <div className="head"><p className="eyebrow">{c.faq.eyebrow}</p><h2 className="sec-title"><Head text={c.faq.title} /></h2></div>
        {/* On wide screens the list becomes a folded paper card: questions on the left leaf, the open
            answer on the right, and a pencil ring drawn round the question that is open. */}
        <div className="qas" style={{ "--n": c.faq.items.length } as React.CSSProperties}>
          {c.faq.items.map((q, i) => (
            <div className="qa" key={i}>
              <button type="button" aria-expanded="false" aria-controls={`qa-${i}`}>
                <span className="qa__t">
                  {q.q}
                  <svg className="qa__ring" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M10 25C5 12 32 4 56 4.5S97 11 95.5 21.5 70 37.5 45 36.5 3.5 31 6 18.5 30 4.5 60 6.5" /></svg>
                </span>
                <span className="plus" />
              </button>
              <div className="qa__a" id={`qa-${i}`}><div><p>{t(q.a)}</p></div></div>
            </div>
          ))}
        </div>
      </div>
    </section>
    </>
  );
}

export function FinalSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  return (
    <>
    <section className="final">
      <span className="final__mark" data-mark="" data-draw=""><Mark /></span>
      <h2><Head text={c.final.title} /></h2>
      <p>{c.final.body}</p>
      <BookLink className="pill pill--gold" whatsapp={c.contact.whatsapp}>Check your date</BookLink>
    </section>
    </>
  );
}
