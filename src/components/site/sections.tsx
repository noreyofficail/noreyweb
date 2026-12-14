/* The home page's sections. The pages that show one section on their own (How it works,
   Packages, ...) use the same components, so a change in the admin shows everywhere. */
import { birr, compareRows, duration, fillTokens } from "@/lib/packages";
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
      {/* The same cards in five layouts the visitor picks: a tilted wall of photos, a round table, a turning
          ring, a flat carousel or a playful grid. Without JavaScript only the grid shows, and the picker stays hidden. */}
      <div className="who-modes" role="group" aria-label="Choose a layout">
        <button className="who-mode" type="button" data-mode="wall" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-20 12 12)"><rect x="4" y="4" width="7" height="7" rx="1.4" /><rect x="13" y="4" width="7" height="7" rx="1.4" /><rect x="4" y="13" width="7" height="7" rx="1.4" /><rect x="13" y="13" width="7" height="7" rx="1.4" /></g></svg>Wall
        </button>
        <button className="who-mode" type="button" data-mode="table" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5.5" /><circle cx="12" cy="2.8" r="1.6" /><circle cx="20" cy="8" r="1.6" /><circle cx="18.6" cy="17.8" r="1.6" /><circle cx="5.4" cy="17.8" r="1.6" /><circle cx="4" cy="8" r="1.6" /></svg>Table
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
      {/* Table layout: the table seen from above, the mic in its middle; the seats round it are the cards
          (first here, so the cards stack above it). */}
      <div className="who-table" aria-hidden="true"><span className="who-table__mic"><Mark /></span></div>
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
      {/* Wall and table layouts: the person talking, in large type beside them. The same words are on the cards. */}
      <div className="who-now" aria-hidden="true">
        <div className="who-now__in">
          <b className="who-now__name"><span className="who__live"><i /><i /><i /><i /></span><span className="who-now__who" /></b>
          <q className="who-now__q" />
          <p className="who-now__hint who-now__hint--wall">Tap any photo to hear from someone else.</p>
          <p className="who-now__hint who-now__hint--table">Drag a seat up to the mic, or tap one.</p>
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

/* The four things that happen, as a scene each (dom/how.ts): the questions dealt like cards, the venue's floor
   plan with the quiet corner lit, the conversation being recorded, the takes cut into one episode and onto the
   drive. Steps past the fourth show their photo. */
type DemoKind = "deck" | "plan" | "rec" | "cut" | null;
const DEMOS: DemoKind[] = ["deck", "plan", "rec", "cut"];
/** raw takes on the editor's tracks: where they start (%), how long, on which track */
const TAKES = [
  { x: 3, w: 15, row: 0 }, { x: 26, w: 11, row: 2 }, { x: 41, w: 19, row: 1 }, { x: 8, w: 12, row: 3 },
  { x: 63, w: 16, row: 0 }, { x: 57, w: 9, row: 3 }, { x: 81, w: 14, row: 2 },
];
/** where each take ends up, cut together into one row (%, from the left) */
const TAKE_TOTAL = TAKES.reduce((s, k) => s + k.w, 0);
const TAKE_AT = TAKES.map((_, i) => TAKES.slice(0, i).reduce((s, k) => s + (k.w / TAKE_TOTAL) * 100, 0));
const pad2 = (n: number) => String(n).padStart(2, "0");

function HowDemo({ kind, d }: { kind: DemoKind; d: SiteData }) {
  const c = d.content;
  const P = photoOf(d);
  if (kind === "deck") {
    const cards = c.people.cards.slice(0, 5);
    return (
      <div className="hdemo hdemo--deck" aria-hidden="true">
        <div className="deck">
          {cards.map((k, i) => (
            <div className="qcard" key={i} data-k={i}>
              <span className="qcard__who">{k.who}</span>
              <p className="qcard__q">{k.question}</p>
              <span className="qcard__mark"><Mark /></span>
            </div>
          ))}
        </div>
        <span className="hdemo__hint">Tap for the next question</span>
      </div>
    );
  }
  if (kind === "plan") {
    const tables = [[70, 92], [138, 70], [70, 168], [138, 150], [206, 112], [92, 236], [168, 222]];
    // a guest's walk: from a table to the corner and back
    const walks = ["M138 70C200 50 260 60 318 66", "M206 112C250 110 290 90 318 74", "M168 222C230 200 280 120 322 80"];
    return (
      <div className="hdemo hdemo--plan" aria-hidden="true">
        <svg viewBox="0 0 400 300" className="plan2">
          <rect className="plan2__room" x="16" y="16" width="368" height="268" pathLength={1} />
          <rect className="plan2__floor" x="232" y="160" width="128" height="100" pathLength={1} />
          <text className="plan2__lbl" x="296" y="214">Dance floor</text>
          {tables.map(([x, y], i) => (
            <g className="plan2__table" key={i} style={{ "--i": i } as React.CSSProperties}>
              <circle cx={x} cy={y} r="17" pathLength={1} />
              {Array.from({ length: 6 }, (_, k) => {
                const a = (k / 6) * Math.PI * 2;
                return <circle key={k} className="plan2__chair" cx={x + Math.cos(a) * 25} cy={y + Math.sin(a) * 25} r="3.4" />;
              })}
            </g>
          ))}
          <rect className="plan2__head" x="40" y="262" width="150" height="10" />
          <g className="plan2__corner">
            <path className="plan2__glow" d="M384 16V132A116 116 0 0 1 268 16Z" />
            <circle className="plan2__mic" cx="338" cy="58" r="6" />
            <rect className="plan2__seat" x="314" y="74" width="14" height="14" rx="4" />
            <rect className="plan2__seat" x="350" y="74" width="14" height="14" rx="4" />
            <text className="plan2__note" x="326" y="124">a quiet corner</text>
          </g>
          {walks.map((w, i) => (
            <g key={i}>
              <path className="plan2__walk" d={w} pathLength={1} />
              <circle className="plan2__guest" r="4.5" style={{ offsetPath: `path("${w}")`, animationDelay: `${i * -2.3}s` }} />
            </g>
          ))}
        </svg>
      </div>
    );
  }
  if (kind === "rec") {
    const guest = c.people.cards[0]?.who ?? "A guest";
    return (
      <div className="hdemo hdemo--rec" aria-hidden="true">
        <div className="rec">
          <div className="rec__top"><i className="rec__dot" /><span>Rec</span><span className="rec__time">00:00:00</span></div>
          <canvas className="rec__wave" />
          <div className="rec__lanes"><span>{guest}</span><span>Norey host</span></div>
        </div>
        <span className="hdemo__hint">Hold to speak up</span>
      </div>
    );
  }
  if (kind === "cut") {
    const clips = c.people.cards.slice(0, 3);
    return (
      <div className="hdemo hdemo--cut" aria-hidden="true">
        <div className="cut">
          <div className="cut__tracks">
            {TAKES.map((k, i) => {
              const w = (k.w / TAKE_TOTAL) * 100;
              return <i className="take" key={i} style={{ "--x0": k.x, "--x1": TAKE_AT[i], "--w0": k.w, "--w1": w, "--row": k.row } as React.CSSProperties} />;
            })}
          </div>
          <p className="cut__label">Your episode</p>
          <div className="cut__drive"><span className="cut__cap" /><span className="cut__body"><Mark /></span></div>
          <div className="cut__clips">
            {clips.map((k, i) => (
              <figure className="clip" key={i} style={{ "--i": i } as React.CSSProperties}>
                <Photo photo={P(k.photo)} sizes="120px" alt="" />
                <figcaption>0:{pad2(20 + i * 13)}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    );
  }
  return null;
}

export function HowSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  const P = photoOf(d);
  const t = (text: string) => fillTokens(text, d.packages);
  const n = c.how.steps.length;
  return (
    <>
    {/* How it works: a timeline on ivory. A gold sound wave joins the steps and draws itself as you scroll.
        With the script and motion (dom/how.ts) each step becomes a pinned scene of its own. */}
    <section data-light="" className="how" id="how">
      <div className="wrap head how__head">
        <p className="eyebrow">{c.how.eyebrow}</p>
        <h2 className="sec-title"><Head text={c.how.title} /></h2>
      </div>
      <ol className="how__steps" style={{ "--n": n } as React.CSSProperties}>
        {c.how.steps.map((s, i) => {
          const kind = DEMOS[i] ?? null;
          return (
          <li className={`hstep${kind ? "" : " hstep--pic"}`} key={i} style={{ "--i": i } as React.CSSProperties}>
            <div className="hstep__frame">
              <div className="hstep__rail" aria-hidden="true">
                <span className="hstep__node">{i + 1}</span>
                {i < n - 1 && (
                  <>
                    <svg className="hstep__wave hstep__wave--h" viewBox="0 0 100 20" preserveAspectRatio="none"><path className="track" d="M0 10C6.25 0 12.5 0 18.75 10S31.25 20 37.5 10S50 0 56.25 10S68.75 20 75 10S87.5 0 100 10" /><path className="ink" d="M0 10C6.25 0 12.5 0 18.75 10S31.25 20 37.5 10S50 0 56.25 10S68.75 20 75 10S87.5 0 100 10" /></svg>
                    <svg className="hstep__wave hstep__wave--v" viewBox="0 0 20 100" preserveAspectRatio="none"><path className="track" d="M10 0C0 6.25 0 12.5 10 18.75S20 31.25 10 37.5S0 50 10 56.25S20 68.75 10 75S0 87.5 10 100" /><path className="ink" d="M10 0C0 6.25 0 12.5 10 18.75S20 31.25 10 37.5S0 50 10 56.25S20 68.75 10 75S0 87.5 10 100" /></svg>
                  </>
                )}
              </div>
              <div className="hstep__pic"><Photo photo={P(s.photo)} sizes="(min-width: 900px) 300px, 80vw" alt="" /></div>
              <div className="hstep__txt">
                <span className="hstep__of" aria-hidden="true">{pad2(i + 1)} <i>/ {pad2(n)}</i></span>
                <h3><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
                <p>{t(s.body)}</p>
                <span className="hstep__bar" aria-hidden="true">{Array.from({ length: n }, (_, k) => <i key={k} className={k < i ? "is-done" : k === i ? "is-now" : ""} />)}</span>
              </div>
              <HowDemo kind={kind} d={d} />
            </div>
          </li>
          );
        })}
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
  const sentences = (q: string) => q.split(/(?<=[.!?])\s+/).filter(Boolean).map((line) => `“${line}”`);
  const capItem = c.voices.items[1] ?? c.voices.items[0];
  const caps = sentences(capItem?.quote ?? "");
  // the clips on the phone (keep.ts plays them like a reel, a tap for the next): the tile's own photo with
  // those captions first, then the other voices, each with their own words
  const clips = [
    { photo: P(c.keep.clips.photo), caps },
    ...c.voices.items.filter((v) => v !== capItem).map((v) => ({ photo: P(v.photo), caps: sentences(v.quote) })),
  ].filter((x) => x.photo && x.caps.length).slice(0, 4);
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
          <div className="phone" data-clips={JSON.stringify(clips.map((x) => x.caps))} style={{ "--n": Math.max(1, clips.length) } as React.CSSProperties}>
            <div className="phone__reel">{clips.map((x, i) => <Photo key={i} photo={x.photo} sizes="240px" alt="" />)}</div>
            {clips.length > 1 && <span className="phone__dots" aria-hidden="true">{clips.map((_, i) => <i key={i} className={i ? undefined : "on"} />)}</span>}
            <span className="phone__cap" aria-hidden="true">{clips[0]?.caps[0] ?? caps[0]}</span>
          </div>
        </article>
        <article className="tile tile--sound tile--gold">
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
          {/* With scripts (keep.ts): the drive in 3D, to turn by dragging, and the visitor's own names
              engraved on it as they type them. The names stay in the browser. */}
          <div className="engrave">
            <label className="engrave__field">
              <span>Try your names</span>
              <input type="text" maxLength={30} autoComplete="off" spellCheck={false} placeholder={c.keep.drive.sampleNames} />
            </label>
            <div className="d3" aria-hidden="true">
              <div className="d3__obj">
                <div className="d3__body">
                  <div className="d3__f d3__front"><span className="d3__names">{c.keep.drive.sampleNames}</span><i className="d3__spark" /></div>
                  <div className="d3__f d3__back"><Mark /></div>
                  <div className="d3__f d3__top" />
                  <div className="d3__f d3__bottom" />
                  <div className="d3__f d3__end" />
                  <div className="d3__f d3__start" />
                </div>
                <div className="d3__plug">
                  <div className="d3__f d3__pfront" />
                  <div className="d3__f d3__pback" />
                  <div className="d3__f d3__ptop" />
                  <div className="d3__f d3__pbottom" />
                  <div className="d3__f d3__pend" />
                </div>
              </div>
              <i className="d3__shadow" />
            </div>
          </div>
        </article>
      </div>
    </section>
    </>
  );
}

/* Packages: one stage (packs.ts). The mic on its stand in 3D, the chosen package's cameras on tripods round
   it (stage/mic-scene.ts, scene "set"), its name huge behind, its details on the left. Picking another,
   by its name or by how long you want to record, floods the stage with its colour from where you picked
   it. Without JavaScript every package shows, one after another; where the 3D can't run, the drawn rig. */
const TONES = ["paper", "slate", "gold"] as const;

export function PackagesSection({ d }: { d: SiteData }) {
  const { content: c } = d;
  const t = (text: string) => fillTokens(text, d.packages);
  const rows = compareRows(d.packages);
  const ps = [...d.packages].sort((a, b) => a.sort - b.sort); // the compare rows' order
  const pick = Math.max(0, ps.findIndex((p) => p.isPick));
  const recs = ps.map((p) => p.recordingMaxMin);
  const step = 15;
  return (
    <>
    <section data-light="" className="packs" id="packages">
      <div className="pset" data-tone={TONES[pick % TONES.length]} data-ground={TONES[pick % TONES.length]}>
        <div className="pset__flood" aria-hidden="true" />
        <p className="pset__giant" aria-hidden="true">{ps[pick]?.name}</p>
        <div className="pset__stage" aria-hidden="true">
          {ps.map((p, i) => (
            <div className="rig pset__rig" data-i={i} key={p.slug} {...(i === pick ? { "data-on": "" } : {})}>
              <Rig cameras={p.cameras} gimbal={p.gimbal} id={`plan-${p.slug}`} />
            </div>
          ))}
        </div>
        <div className="wrap pset__ui">
          <div className="head packs__head">
            <p className="eyebrow">{c.packagesSection.eyebrow}</p>
            <h2 className="sec-title"><Head text={c.packagesSection.title} /></h2>
          </div>
          <div className="pset__pick" role="group" aria-label="Packages">
            {ps.map((p, i) => (
              <button type="button" className="pset__tab" data-i={i} key={p.slug} aria-pressed={i === pick} aria-controls={`plan-${p.slug}-panel`}
                data-cams={p.cameras} data-gimbal={p.gimbal ? "1" : "0"} data-rec={p.recordingMaxMin} data-tone={TONES[i % TONES.length]} data-name={p.name}>
                {p.name}
              </button>
            ))}
          </div>
          <div className="pset__plans">
            {ps.map((p, i) => (
              <article className={`plan${p.isPick ? " plan--pick" : ""}`} id={`plan-${p.slug}-panel`} data-i={i} key={p.slug} {...(i === pick ? { "data-on": "" } : {})}>
                <p className="plan__tag">{p.isPick ? "Most chosen" : ""}</p>
                <h3><span className="plan__name" style={{ viewTransitionName: `pkg-${p.slug}` }}>{p.name}</span></h3>
                <p className="plan__line">{p.line}</p>
                <p className="plan__price"><span className="plan__num">{birr(p.priceBirr)}</span> birr</p>
                <ul className="plan__specs">
                  {rows.map((r) => {
                    const cell = r.cells[i];
                    if (!cell) return null;
                    return (
                      <li key={r.label}>
                        <Ic name={cell.icon ?? "mic"} />
                        <span><b>{cell.title}</b>{cell.sub && <> {cell.sub}</>}</span>
                      </li>
                    );
                  })}
                </ul>
                <div className="plan__cta">
                  <BookLink className="pill pill--gold pill--sm" whatsapp={d.content.contact.whatsapp} pack={p.slug} packName={p.name} label={`Book ${p.name}`}>Book</BookLink>
                  <a className="textlink" href={`/packages/${p.slug}`} aria-label={`Learn more about ${p.name}`}>Learn more</a>
                </div>
              </article>
            ))}
          </div>
          <div className="pset__len">
            <label htmlFor="pset-len">How long do you want to record?</label>
            <output htmlFor="pset-len" className="pset__out">{duration(ps[pick]?.recordingMaxMin ?? step)}</output>
            <input id="pset-len" type="range" min={step} max={Math.max(step, ...recs)} step={step} defaultValue={ps[pick]?.recordingMaxMin ?? step} aria-valuetext={duration(ps[pick]?.recordingMaxMin ?? step)} />
          </div>
          <a className="textlink pset__more" href="#compare">Compare packages</a>
        </div>
      </div>

      <div className="wrap compare" id="compare">
        <h3 className="compare__title">Compare packages.</h3>
        <table className="compare__table">
          <caption className="sr-only">What each package includes</caption>
          <thead>
            <tr>
              <td className="rl" />
              {ps.map((p) => <th scope="col" key={p.slug}>{p.name}<small>{birr(p.priceBirr)} birr</small></th>)}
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

/** The home page's packages: the three side by side, each its camera plan, name, price and one line, the
    card opening the package's page (the full comparison is on Packages). */
export function PackRow({ d }: { d: SiteData }) {
  const { content: c } = d;
  const ps = [...d.packages].sort((a, b) => a.sort - b.sort);
  return (
    <section data-dark="" className="prow" id="packages">
      <div className="wrap">
        <h2 className="sec-title prow__title"><Head text={c.packagesSection.title} /></h2>
        <ul className="prow__list">
          {ps.map((p) => (
            <li key={p.slug}>
              <a className={`prow__card${p.isPick ? " prow__card--pick" : ""}`} href={`/packages/${p.slug}`}>
                <span className="rig prow__rig"><Rig cameras={p.cameras} gimbal={p.gimbal} id={`row-${p.slug}`} /></span>
                <span className="prow__name" style={{ viewTransitionName: `pkg-${p.slug}` }}>{p.name}</span>
                <span className="prow__price">{birr(p.priceBirr)} birr</span>
                <span className="prow__line">{p.line}</span>
              </a>
            </li>
          ))}
        </ul>
        <a className="textlink prow__more" href="/packages#compare">Compare packages</a>
      </div>
    </section>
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
    <section data-light="" className="final">
      <span className="final__mark" data-mark="" data-draw=""><Mark /></span>
      <h2><Head text={c.final.title} /></h2>
      <p>{c.final.body}</p>
      <BookLink className="pill pill--gold" whatsapp={c.contact.whatsapp}>Check your date</BookLink>
    </section>
    </>
  );
}
