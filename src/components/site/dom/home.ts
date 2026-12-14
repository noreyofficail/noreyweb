/* Home page behaviour: scroll scenes, tiles, the people (ring / carousel / grid), the packages stage (packs.ts), questions.
   The markup (word spans, drawings, dots, waveform) is rendered on the server; this only animates it. */
import { $, $$, clamp, prefersReduced, type Scope } from "./scope";
import { reveal } from "./site";
import { closeStage, dropStage, openStage, stageTier, stillFromNowOn } from "../stage/engine";
import { mountStills, type Stills } from "../stage/stills";
import { THRU_LOAD_AT, thruAt } from "../stage/ring-timing";
import { splitForTyping, typeOut } from "./type";
import { finalDust } from "./dust";
import { initPacks } from "./packs";
import { initHow } from "./how";
import { initKeep } from "./keep";
import { initTouches } from "./touches";

export function initHome(s: Scope) {
  const reduce = prefersReduced();

  // the headline types itself in (type.ts); the section titles do as they arrive (reveal)
  const heroTitle = $(".hero__title");
  if (heroTitle && !reduce) {
    const letters = splitForTyping(heroTitle);
    s.timeout(() => typeOut(s, letters, 1100), 250);
  }
  // the closing section: dust gathers into the two-rings mark (dust.ts)
  finalDust(s);

  /* ---------- scroll-driven scenes ---------- */
  const howList = $(".how__steps");
  const hsteps = $$(".hstep");
  const hero = $(".hero");
  const plannersImg = $<HTMLElement>(".planners > .pwall");

  /* The 3D mic at the top (stage/mic-scene.ts). The stylesheet already shows the pinned ivory stage
     when scripts run and motion is allowed; if the scene can't be drawn, .hero--flat puts the photo
     back. Caption i shows while the scroll is inside SHOT_WIN[i] (matching the scene's KEYS). */
  const stageHost = $(".hero__stage");
  const shots = $$(".hero__shot");
  const frameEl = $(".hero__frame");
  const thruEl = $(".hero__thru");
  // the ring's photos are fetched only on the way to it (their addresses wait in data-src/-srcset)
  let thruLoaded = false;
  const loadThru = () => {
    if (thruLoaded) return;
    thruLoaded = true;
    $$<HTMLImageElement>(".hero__thru img[data-src]").forEach((img) => {
      img.sizes = img.dataset.sizes ?? "";
      img.srcset = img.dataset.srcset ?? "";
      img.src = img.dataset.src ?? "";
    });
  };
  const tc = $(".hero__tc");
  const SHOT_WIN: [number, number][] = [[0.19, 0.36], [0.5, 0.67], [0.7, 0.8], [0.975, 2]]; // the last once the strip has settled
  let stage: { setProgress(p: number): void; stop(): void } | null = null;
  let stills: Stills | null = null; // the set as pictures, where the 3D can't run (stage/stills.ts)
  const loadEl = $(".hero__load");
  const loadPct = $(".hero__load b");
  const staged = () => !!(hero && stageHost && !hero.classList.contains("hero--flat") && getComputedStyle(stageHost).display !== "none");
  const flat = () => {
    hero?.classList.add("hero--flat");
    hero?.classList.remove("hero--moved"); // else .hero__copy stays hidden over the photo
    hero?.toggleAttribute("data-dark", false);
    onScroll();
  };

  let ticking = false;
  const frame = () => {
    ticking = false;
    const vh = innerHeight;

    if (!reduce && plannersImg?.parentElement) {
      const r = plannersImg.parentElement.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        const p = (vh - r.top) / (vh + r.height);
        plannersImg.style.translate = `0 ${((p - 0.5) * -10).toFixed(2)}%`;
      }
    }

    // How it works: the wave between steps draws as the list scrolls through the screen;
    // a step lights up when the wave reaches it. (--f = how much of the wave after step i is drawn.)
    // (not while how.ts shows the steps as pinned scenes: the wave is hidden then)
    if (!reduce && howList && hsteps.length && !howList.parentElement?.closest(".how--stage")) {
      const r = howList.getBoundingClientRect();
      const p = clamp((vh * 0.72 - r.top) / Math.max(r.height * 0.8, 1));
      const span = Math.max(hsteps.length - 1, 1);
      hsteps.forEach((li, i) => {
        li.style.setProperty("--f", clamp(p * span - i).toFixed(3));
        li.classList.toggle("is-reached", p > 0.02 && p * span >= i - 0.02);
      });
    }

    if (hero && staged()) {
      // the pinned studio: how far through the pin, which caption, the camera monitor's clock
      const r = hero.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, hero.offsetHeight - vh));
      const hp = clamp(p / 0.07);
      hero.style.setProperty("--hp", hp.toFixed(3));
      hero.classList.toggle("hero--moved", hp >= 1);
      let dark = false;
      shots.forEach((el, i) => {
        const [a, b] = SHOT_WIN[i] ?? [2, 2];
        const on = p >= a && p < b;
        el.classList.toggle("is-on", on);
        if (on && !el.classList.contains("hero__shot--end")) dark = true;
      });
      hero.style.setProperty("--cap", dark ? "1" : "0");
      frameEl?.classList.toggle("is-on", p > 0.08 && p < 0.86);
      if (tc) {
        const sec = Math.floor(p * 754);
        const hms = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((n) => String(n).padStart(2, "0"));
        tc.textContent = hms.join(":");
      }
      // through the ring (site.css .hero__thru, stage/ring-timing.ts): the 3D stage times the picture to
      // its camera; as pictures (or while the 3D loads) it follows the scroll here
      if (p >= THRU_LOAD_AT) loadThru();
      const t = thruAt(stage ? 0 : p);
      hero.style.setProperty("--thru", t.thru.toFixed(3));
      hero.style.setProperty("--iris", t.iris.toFixed(3));
      hero.style.setProperty("--flash", t.flash.toFixed(3));
      hero.style.setProperty("--st", t.st.toFixed(3));
      thruEl?.classList.toggle("is-open", t.open);
      // the stage is ivory throughout (the bar stays light); the read-outs go as the mic fades out
      hero.classList.toggle("hero--done", p >= 0.905);
      stage?.setProgress(p);
      stills?.setProgress(p);
    } else if (!reduce && hero) {
      // Hero: the photo grows and the words lift as it scrolls away.
      const r = hero.getBoundingClientRect();
      hero.style.setProperty("--hp", clamp(-r.top / r.height).toFixed(3));
    }
  };
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      s.raf(frame);
    }
  };
  s.on(window, "scroll", onScroll, { passive: true });
  s.on(window, "resize", onScroll);
  frame();

  // three.js is only fetched once the page has finished loading, so it never holds up the first paint.
  // The engine (stage/engine.ts) picks how much this device draws and keeps a loaded stage between pages.
  if (staged() && stageHost) {
    const load = () => {
      if (s.signal.aborted || !staged()) return;
      const { tier, fixed } = stageTier();
      const showStills = () => {
        if (stills || !stageHost) return stills;
        stills = mountStills(stageHost);
        hero?.classList.add("hero--still");
        onScroll();
        return stills;
      };
      if (tier === "still") return void showStills();
      loadEl?.classList.add("is-on");
      const opened = openStage(stageHost, tier, fixed, {
        progress: (f) => {
          hero?.style.setProperty("--load", f.toFixed(3));
          if (loadPct) loadPct.textContent = `${Math.round(f * 100)}%`;
        },
        slow: () => {
          // The governor gave up everything it could and frames still run long: pictures from now on.
          // They take over once the first is in (until then the 3D keeps drawing underneath); if it
          // can't be loaded, the 3D stays.
          stillFromNowOn();
          showStills()?.first.then(
            () => {
              if (s.signal.aborted) return;
              dropStage();
              stage = null;
              hero?.classList.remove("hero--live");
              onScroll(); // the page now drives the ring photo layer (the stage's values went with it)
            },
            () => {
              stills?.stop();
              stills = null;
              hero?.classList.remove("hero--still");
            },
          );
        },
      });
      opened.stage
        .then((st) => {
          if (s.signal.aborted) return;
          if (!staged()) {
            // the hero changed meanwhile (to the photo): nothing to show the stage in
            loadEl?.classList.remove("is-on");
            closeStage();
            return;
          }
          stage = st;
          onScroll();
          // shown once the mic's first frame is drawn; a stage kept from an earlier visit is usually
          // ready already, and shows at once
          st.ready.then(() => {
            if (stage === st) s.timeout(() => hero?.classList.add("hero--live"), opened.reused ? 0 : 120);
          });
        })
        .catch(() => {
          dropStage();
          if (!s.signal.aborted) flat(); // no WebGL (the renderer throws) or the file failed to load
        });
    };
    s.signal.addEventListener("abort", () => {
      closeStage(); // kept for the next visit to this page (engine.ts)
      stage = null;
      stills?.stop();
      stills = null;
      // Next keeps this page's markup while away (cacheComponents): it starts over on the way back
      hero?.classList.remove("hero--live", "hero--still");
      loadEl?.classList.remove("is-on");
      hero?.style.removeProperty("--load");
      if (loadPct) loadPct.textContent = "0%";
    });
    if (document.readyState === "complete") s.timeout(load, 200);
    else s.on(window, "load", () => s.timeout(load, 200), { once: true });
  }

  /* ---------- tiles that only animate while visible ---------- */
  const waveBars = $$(".ep__wave i");
  const epTime = $(".ep__time");
  let head = 15;
  let headTimer: number | null = null;
  const drawHead = () => {
    waveBars.forEach((b, k) => b.classList.toggle("on", k < head));
    const t = 768 + head * 4; // seconds, purely illustrative
    if (epTime) epTime.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  };
  const viewIO = s.io(
    (entries) => entries.forEach((e) => {
      e.target.classList.toggle("in-view", e.isIntersecting);
      if (reduce) return;
      if (e.target.classList.contains("tile--episode") && waveBars.length) {
        s.clearInterval(headTimer);
        headTimer = e.isIntersecting ? s.interval(() => { head = (head + 1) % waveBars.length; drawHead(); }, 280) : null;
      }
    }),
    { threshold: 0.35 },
  );
  $$(".tile").forEach((t) => viewIO.observe(t));

  reveal(s, ".eyebrow, .sec-title, .sec-sub, .tile, .pset__pick, .pset__plans, .pset__len, .pset__more, .compare__title, .compare__table, .packs__note, .perks li, .planners .pill, .qa, .final h2, .final p, .final .pill");

  /* ---------- who sits down: the same cards as a tilted wall, a turning ring, a flat carousel or a grid ----------
     One person "talks" at a time (gold ring, moving voice bars, their question). The picker morphs the
     cards from one layout to the next; arrows, a swipe or a tap move to another person. */
  const who = $(".who");
  // Copies left by an earlier run (React runs effects twice in development) are cleared first.
  if (who) $$(".who__card--echo", who).forEach((e) => e.remove());
  const real = who ? $$(".who__card", who) : [];
  if (who && real.length) {
    type Mode = "wall" | "table" | "ring" | "flat" | "grid";
    const n = real.length;
    const modeBtns = $$<HTMLButtonElement>(".who-mode");
    const whoPause = $(".who-pause");
    const isMode = (m: string | null): m is Mode => m === "wall" || m === "table" || m === "ring" || m === "flat" || m === "grid";
    let mode: Mode = "wall";
    try {
      const saved = sessionStorage.getItem("norey-who-layout");
      if (isMode(saved)) mode = saved;
    } catch {}

    // Echoes: decorative copies that fill out the wall and the ring. Hidden from screen readers; in the
    // carousel and the grid they wait, invisible, under the card they copy.
    const T = n * Math.ceil(64 / n);
    const RN = Math.min(T, n * Math.ceil(16 / n)); // the ring uses this many; the rest wait out of sight
    const STAG = Math.min(T, 20); // the stagger counts at most 20 cards (see --i in site.css)
    for (let i = n; i < T; i++) {
      const e = real[i % n].cloneNode(true) as HTMLElement;
      e.classList.add("who__card--echo");
      e.setAttribute("aria-hidden", "true");
      e.style.setProperty("--i", String(i));
      who.append(e);
    }
    const all = $$(".who__card", who);
    const srcOf = (i: number) => i % n;

    let on = 0;
    const rel = all.map(() => 0); // carousel: each card's place left or right of the centre
    let spin = 0; // ring: how far the wreath has turned, in degrees
    let drift = 0; // wall: how far the wall has slid, in pixels
    let inView = false;
    let hovering = false;
    let paused = false;
    let timer: number | null = null;
    // While a layout change or the arrival is still travelling (until settledAt) the ring holds still,
    // then eases into turning; nothing rewrites a card's target while its transition runs.
    let settledAt = 0;
    const moveUntil = all.map(() => 0); // the two cards changing places keep their own transition until then
    const arriveAt = all.map(() => 0); // …and the card going back heads for one fixed angle (any change restarts a transition)

    // Hidden for the drop-in only now that this script is running (never stuck hidden if it fails).
    who.classList.add("who--armed", "who--stage");

    // Every layout sets every angle (rx and rz2 default to 0), so one layout never leaves a tilt behind for the next.
    const set = (c: HTMLElement, v0: Record<string, number>) => {
      const v: Record<string, number> = { rx: 0, rz2: 0, ...v0 };
      for (const k in v) c.style.setProperty(`--${k}`, String(v[k]) + (k === "rz" || k === "ry" || k === "rx" || k === "rz2" ? "deg" : k === "s" || k === "o" || k === "z" ? "" : "px"));
      c.classList.toggle("is-off", v.o === 0); // invisible cards can't be clicked
    };
    const tiltOf = (c: HTMLElement) => parseFloat(getComputedStyle(c).getPropertyValue("--tilt")) || 0;

    // Grid positions come from the real grid styles: a hidden copy (without the echoes) is laid out and measured.
    const measureGrid = () => {
      const ghost = who.cloneNode(true) as HTMLElement;
      ghost.className = "who who--measure";
      ghost.dataset.layout = "grid";
      ghost.setAttribute("aria-hidden", "true");
      ghost.removeAttribute("style");
      ghost.querySelectorAll(".who__card--echo").forEach((c) => c.remove());
      ghost.querySelectorAll(".who__card").forEach((c) => c.classList.remove("is-on", "is-moving"));
      who.after(ghost);
      const box = ghost.getBoundingClientRect();
      const rects = $$(".who__card", ghost).map((c) => c.getBoundingClientRect());
      ghost.remove();
      return { h: box.height, rects: rects.map((r) => ({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height })) };
    };
    // Measured again only when the width changes (not on every hover, nor when a phone's address bar slides).
    let gridCache: { w: number; m: ReturnType<typeof measureGrid> } | null = null;
    const gridAt = (W: number) => {
      if (!gridCache || gridCache.w !== W) gridCache = { w: W, m: measureGrid() };
      return gridCache.m;
    };

    // Ring: the photos circle the person talking on a tilted turntable, seen from a little above.
    // Cards at the back are smaller and paler, cards in front larger, cards at the sides turn with
    // the curve. The person talking always stays on top, so no photo ever covers their question.
    const ring = () => {
      const W = who.clientWidth;
      const phone = W < 700;
      const R = phone ? W * 0.41 : clamp(W * 0.42, 300, 540); // the turntable's radius, across
      const f = R * 3.2; // camera distance: the front photos come out ×1.45, the back ones ×0.76
      const sw = phone ? clamp(R * 0.27, 40, 64) : clamp(R * 0.18, 60, 96);
      const sh = sw * (4 / 3);
      const sF = f / (f - R);
      const sB = f / (f + R);
      const cw = phone ? Math.min(W * 0.5, 220) : clamp(W * 0.24, 230, 290);
      const ch = cw * (4 / 3);
      // The turntable's depth shows as height b: its front passes just under the centre card, its back just over it.
      const b = ch / 2 + sh * sF * 0.35;
      const pad = 14;
      const oy = pad + b + (sh * sB) / 2;
      const H = oy + b + (sh * sF) / 2 + 24;
      return { W, R, f, sw, sh, cw, ch, b, oy, H, cx: W / 2, cy: oy };
    };
    // How fast the turntable turns right now, in degrees per millisecond (it eases in after a change).
    const easeIn = () => clamp((performance.now() - settledAt) / 1000, 0, 1);
    const rate = () => (spinning() ? 0.006 * easeIn() : 0);
    // How far the ring will turn in the next ms milliseconds, counting the ease-in after a change.
    const spinAhead = (ms: number) => {
      if (!spinning()) return 0;
      const now = performance.now();
      let a = 0;
      for (let k = 0; k < 20; k++) a += 0.006 * clamp((now + ((k + 0.5) * ms) / 20 - settledAt) / 1000, 0, 1) * (ms / 20);
      return a;
    };
    const MOVE = 1020; // a card changing places keeps its own transition this long (CSS: 0.9 s)
    const ringSet = (g: ReturnType<typeof ring>) => {
      const now = performance.now();
      all.forEach((c, i) => {
        if (i === on) {
          set(c, { x: g.cx - g.cw / 2, y: g.cy - g.ch / 2, w: g.cw, h: g.ch, rz: 0, ry: 0, s: 1, o: 1, z: 60 });
          return;
        }
        if (i >= RN) {
          set(c, { x: g.cx - g.sw / 2, y: g.cy - g.sh / 2, w: g.sw, h: g.sh, rz: 0, ry: 0, s: 0.6, o: 0, z: 0 });
          return;
        }
        // A card going back heads for where its spot will be when it arrives, fixed once, so its target holds still.
        let a = moveUntil[i] > now ? arriveAt[i] : (i * 360) / RN + spin;
        a = ((((a + 180) % 360) + 360) % 360) - 180; // kept within ±180°, so a layout change never spins a card round twice
        const t = (a * Math.PI) / 180;
        const X = g.R * Math.sin(t);
        const Z = g.R * Math.cos(t); // toward you
        const p = g.f / (g.f - Z);
        const depth = (Z / g.R + 1) / 2; // 0 at the back … 1 at the front
        set(c, {
          x: g.cx + X * p - g.sw / 2, y: g.oy + (Z / g.R) * g.b - g.sh / 2, w: g.sw, h: g.sh,
          rz: 0, ry: Math.sin(t) * 42, s: p, o: 0.45 + 0.55 * depth, z: 1 + Math.round(depth * 40),
        });
      });
    };

    // Wall: the photos lie in rows on a plane that is turned and tilted back, seen in perspective; the
    // left and bottom come toward you. It ends at a straight edge, with the person talking beside it
    // (below it on phones), and slides slowly while on screen.
    const view = who.parentElement as HTMLElement;
    const nowBox = $(".who-now", view);
    const nowWho = $(".who-now__who", view);
    const nowQ = $(".who-now__q", view);
    const nowIn = $(".who-now__in", view);
    const PHI = -20, TH = 30, PSI = 14; // degrees: turned, tilted back, swung away on the right
    const rad = Math.PI / 180;
    const [cP, sP, cT, sT, cS, sS] = [Math.cos(PHI * rad), Math.sin(PHI * rad), Math.cos(TH * rad), Math.sin(TH * rad), Math.cos(PSI * rad), Math.sin(PSI * rad)];
    const nameOf = (k: number) => real[k].querySelector(".who__name")?.textContent?.trim() ?? "";
    const questionOf = (k: number) => real[k].querySelector(".who__q")?.textContent?.trim() ?? "";
    let shown = -1;
    const fillNow = (k: number) => {
      if (nowWho) nowWho.textContent = nameOf(k);
      if (nowQ) nowQ.textContent = questionOf(k);
    };
    // On phones the words sit under the wall; the space kept for them fits the longest question.
    let nowMax: { w: number; h: number } | null = null;
    const nowHeight = (W: number) => {
      if (!nowBox) return 0;
      if (!nowMax || nowMax.w !== W) {
        let h = 0;
        real.forEach((_, k) => { fillNow(k); h = Math.max(h, nowBox.offsetHeight); });
        fillNow(on);
        nowMax = { w: W, h };
      }
      return nowMax.h;
    };
    const wall = () => {
      const W = who.clientWidth;
      const phone = W < 700;
      const bleed = who.offsetLeft; // the wall runs on to the edge of the screen
      const H0 = phone ? clamp(W * 0.86, 260, 360) : clamp(innerHeight * 0.64, 440, 620);
      const L = -bleed;
      const Rt = phone ? W + bleed : W * 0.56;
      const gap = phone ? 10 : 16;
      // Enough to reach the corners once turned and tilted. The right side leans away and comes out
      // smaller, so the wall is made wider and set a little to the right.
      const half = (Math.hypot(Rt - L, H0) / 2) * 1.12;
      let cw = phone ? clamp((Rt - L) * 0.24, 80, 110) : clamp((Rt - L) * 0.155, 110, 160);
      const fit = () => {
        const ch = cw * (4 / 3);
        return { ch, cols: Math.ceil((2 * half * 1.18) / (cw + gap)), rows: Math.ceil((2 * half) / (ch + gap)) + 1 };
      };
      let m = fit();
      // There are only T cards: on very wide screens the photos grow instead of the wall running out.
      while (m.cols * m.rows > T) { cw *= 1.06; m = fit(); }
      return { W, phone, H0, Rt, cx: (L + Rt) / 2 + (cw + gap) * 0.6, cy: H0 / 2, cw, ch: m.ch, gap, cols: m.cols, rows: m.rows, f: 1500 };
    };
    let wg: ReturnType<typeof wall> | null = null;
    const wallSet = (g: ReturnType<typeof wall>) => {
      const px = g.cw + g.gap;
      const py = g.ch + g.gap;
      const totH = g.rows * py;
      const slots = Math.min(T, g.cols * g.rows);
      all.forEach((c, i) => {
        if (i >= slots) {
          set(c, { x: g.cx - g.cw / 2, y: g.cy - g.ch / 2, w: g.cw, h: g.ch, rz: 0, ry: 0, s: 0.6, o: 0, z: 0 });
          return;
        }
        const u = ((i % g.cols) - (g.cols - 1) / 2) * px;
        let v = (Math.floor(i / g.cols) - (g.rows - 1) / 2) * py - drift;
        v = ((((v + totH / 2) % totH) + totH) % totH) - totH / 2; // a row leaving the top comes back at the bottom, out of sight
        const u1 = u * cP - v * sP;
        const v1 = u * sP + v * cP;
        const x3 = u1 * cS + v1 * sT * sS;
        const y3 = v1 * cT;
        const z3 = -u1 * sS + v1 * sT * cS; // toward you
        const p = g.f / (g.f - z3);
        set(c, {
          x: g.cx + x3 * p - g.cw / 2, y: g.cy + y3 * p - g.ch / 2, w: g.cw, h: g.ch,
          rz: 0, ry: PSI, rx: TH, rz2: PHI, s: p, o: 1, z: 1 + Math.round(clamp((z3 + 800) / 40, 0, 40)),
        });
      });
    };

    // Table: a round table seen from above with the mic in its middle (.who-table) and a seat for each
    // person round it; the person talking has pulled their seat in toward the mic. Their words sit beside
    // the table (below it on phones), as on the wall. A seat can be dragged in to the mic (see tableDrag).
    const tableEl = $(".who-table", view);
    const table = () => {
      const W = who.clientWidth;
      const phone = W < 700;
      const H0 = phone ? clamp(W * 0.98, 300, 420) : clamp(innerHeight * 0.64, 440, 620);
      const cx = phone ? W / 2 : W * 0.3;
      const cy = H0 / 2;
      const sw = phone ? clamp(W * 0.17, 54, 74) : clamp(H0 * 0.17, 76, 104); // a seat, across
      const R = Math.min(H0 / 2 - sw / 2 - 8, cx - sw / 2 - 6); // where the seats stand
      const TR = R - sw * 0.62; // the table's radius
      const rOn = Math.max(TR * 0.55, TR * 0.25 + sw * 0.65); // where the person talking sits
      return { W, phone, H0, cx, cy, sw, R, TR, rOn };
    };
    const seatAngle = (k: number) => -Math.PI / 2 + (k * 2 * Math.PI) / n;
    const tableSet = (g: ReturnType<typeof table>) => {
      real.forEach((c, k) => {
        if (seat?.moved && seat.k === k) return; // being dragged: it stays under the finger
        const a = seatAngle(k);
        const r = k === on ? g.rOn : g.R;
        set(c, { x: g.cx + Math.cos(a) * r - g.sw / 2, y: g.cy + Math.sin(a) * r - g.sw / 2, w: g.sw, h: g.sw, rz: 0, ry: 0, s: k === on ? 1.3 : 1, o: 1, z: k === on ? 30 : 10 });
      });
      if (tableEl) {
        tableEl.style.left = `${who.offsetLeft + g.cx - g.TR}px`;
        tableEl.style.top = `${who.offsetTop + g.cy - g.TR}px`;
        tableEl.style.width = tableEl.style.height = `${2 * g.TR}px`;
      }
    };
    // the person talking's words, beside the wall or the table (faded in when they change)
    const sayNow = () => {
      if (shown === on) return;
      fillNow(on);
      if (shown !== -1 && !reduce) nowIn?.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: "cubic-bezier(.2,.7,.2,1)" });
      shown = on;
    };
    const placeNow = (phone: boolean, W: number, H0: number, left: number) => {
      if (!nowBox) return;
      nowBox.classList.toggle("who-now--desk", !phone);
      nowBox.style.left = `${who.offsetLeft + (phone ? 0 : left)}px`;
      nowBox.style.width = `${phone ? W : W * 0.36}px`;
      nowBox.style.top = `${who.offsetTop + (phone ? H0 + 18 : H0 / 2)}px`;
    };

    const place = () => {
      const W = who.clientWidth;
      let H = 0;
      all.forEach((c, i) => c.classList.toggle("is-on", i === on));
      // on the wall, every copy of the person talking lights up too
      all.forEach((c, i) => c.classList.toggle("is-same", mode === "wall" && i !== on && srcOf(i) === on));
      nowBox?.classList.toggle("is-shown", mode === "wall" || mode === "table");
      tableEl?.classList.toggle("is-shown", mode === "table");
      if (mode === "wall") {
        const g = (wg = wall());
        who.style.setProperty("--clip-r", g.phone ? "calc(100% + 50vw)" : `${g.Rt}px`);
        who.style.setProperty("--clip-b", `${g.H0}px`);
        placeNow(g.phone, W, g.H0, W * 0.62);
        H = g.phone ? g.H0 + 18 + nowHeight(W) + 8 : g.H0;
        wallSet(g);
        sayNow();
      } else if (mode === "table") {
        const g = table();
        placeNow(g.phone, W, g.H0, W * 0.62);
        H = g.phone ? g.H0 + 18 + nowHeight(W) + 8 : g.H0;
        tableSet(g);
        sayNow();
      } else if (mode === "ring") {
        const g = ring();
        H = g.H;
        ringSet(g);
        // the soft floor under the turntable
        who.style.setProperty("--fy", `${g.oy}px`);
        who.style.setProperty("--frx", `${g.R * 1.18}px`);
        who.style.setProperty("--fry", `${g.b * 1.2 + g.sh * 0.6}px`);
      } else if (mode === "flat") {
        const w = clamp(W * 0.6, 220, 400);
        const h = w * 1.3;
        const gap = W < 700 ? 14 : 28;
        H = h + 40;
        real.forEach((c, k) => {
          let r = (((k - on) % n) + n) % n;
          if (r > n / 2) r -= n;
          // A card that comes round from one end to the other jumps there unseen instead of flying across.
          c.classList.toggle("no-tr", Math.abs(r - rel[k]) > n / 2);
          rel[k] = r;
          const a = Math.abs(r);
          // cover-flow: the cards either side turn to face the middle
          set(c, { x: W / 2 - w / 2 + r * (w * 0.84 + gap), y: 20, w, h, rz: 0, ry: a === 0 ? 0 : -Math.sign(r) * 38, s: a === 0 ? 1 : a === 1 ? 0.84 : 0.7, o: a === 0 ? 1 : a === 1 ? 0.88 : a === 2 ? 0.45 : 0, z: 10 - a });
        });
      } else {
        const g = gridAt(W);
        H = g.h;
        real.forEach((c, k) => {
          const r = g.rects[k];
          set(c, { x: r.x, y: r.y, w: r.w, h: r.h, rz: k === on ? 0 : tiltOf(c), ry: 0, s: k === on ? 1.04 : 1, o: 1, z: k === on ? 3 : 1 });
        });
      }
      // In the carousel and the grid, each echo hides under the card it copies (so it flies out from there next time).
      if (mode === "flat" || mode === "grid" || mode === "table") {
        all.forEach((c, i) => {
          if (i < n) return;
          const src = real[srcOf(i)];
          const g = (k: string) => parseFloat(src.style.getPropertyValue(`--${k}`)) || 0;
          set(c, { x: g("x"), y: g("y"), w: g("w"), h: g("h"), rz: g("rz"), ry: g("ry"), s: 0.8, o: 0, z: 0 });
        });
      }
      who.style.setProperty("--stage-h", `${Math.ceil(H)}px`);
      if (all.some((c) => c.classList.contains("no-tr"))) s.raf(() => s.raf(() => all.forEach((c) => { if (!c.classList.contains("is-dragged")) c.classList.remove("no-tr"); })));
    };

    // The wreath turns about once a minute while the ring is on screen and not paused.
    let spinFrame: number | null = null;
    let last = 0;
    const spinning = () => (mode === "ring" || mode === "wall") && !reduce && !paused && inView;
    const tick = (t: number) => {
      spinFrame = null;
      if (!spinning()) {
        who.classList.remove("who--spinning");
        return;
      }
      const dt = last ? t - last : 0;
      last = t;
      spinFrame = s.raf(tick);
      // Still travelling into place: hold still, so no running transition gets a new target.
      if (performance.now() < settledAt) return;
      who.classList.add("who--spinning");
      if (mode === "ring") {
        spin = (spin + dt * rate()) % 360;
        ringSet(ring());
      } else {
        drift += dt * 0.022 * easeIn(); // about 22 px a second
        if (!wg) wg = wall();
        wallSet(wg);
      }
    };
    const startSpin = () => {
      if (spinFrame === null && spinning()) {
        last = 0;
        spinFrame = s.raf(tick);
      }
    };

    const goTo = (k: number) => {
      const prev = on;
      on = (((k % n) + n) % n);
      if (prev === on) return;
      if (mode !== "ring") { place(); return; }
      // The two cards changing places keep their transition while the turntable turns. Each card keeps
      // its own end time, so pressing Next twice quickly never cuts a card's move short.
      const until = performance.now() + MOVE;
      [prev, on].forEach((i) => { moveUntil[i] = until; all[i].classList.add("is-moving"); });
      arriveAt[prev] = (prev * 360) / RN + spin + spinAhead(MOVE);
      s.timeout(() => {
        const now = performance.now();
        all.forEach((c, i) => { if (moveUntil[i] <= now) c.classList.remove("is-moving"); });
      }, MOVE + 5);
      place();
    };
    const run = () => {
      s.clearInterval(timer);
      timer = !reduce && inView && !hovering && !paused ? s.interval(() => goTo(on + 1), 3200) : null;
      startSpin();
    };
    // Table: the seat being dragged (see below); ended by a change of layout, a cancel or letting go
    let seat: { k: number; id: number; x: number; y: number; cx: number; cy: number; moved: boolean; touch: boolean } | null = null;
    const endSeat = () => {
      const was = seat;
      if (!was) return null;
      seat = null;
      const c = real[was.k];
      if (c.hasPointerCapture?.(was.id)) c.releasePointerCapture(was.id);
      c.classList.remove("no-tr", "is-dragged");
      if (was.moved && was.touch) hovering = false;
      return was;
    };
    const setMode = (m: Mode, animate: boolean) => {
      endSeat();
      mode = m;
      who.dataset.layout = m;
      who.classList.remove("who--spinning");
      // the last card starts (STAG-1)×40 ms late and travels 0.9 s
      const travel = 950 + STAG * 40;
      settledAt = Math.max(settledAt, performance.now() + (animate ? travel : 0));
      modeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
      if (animate) {
        try { sessionStorage.setItem("norey-who-layout", m); } catch {}
        who.classList.add("who--switching"); // a small stagger while the cards travel
        s.timeout(() => who.classList.remove("who--switching"), travel);
      }
      place();
    };
    setMode(mode, false);

    s.io(([e]) => {
      inView = e.isIntersecting;
      who.classList.toggle("in-view", inView);
      if (inView && !who.classList.contains("in")) {
        who.classList.add("in");
        // the arrival staggers 90 ms per card (see .who:not(.landed)) and each drop takes 0.9 s
        const drop = 950 + STAG * 90;
        settledAt = Math.max(settledAt, performance.now() + drop);
        s.timeout(() => who.classList.add("landed"), drop);
      }
      run();
    }, { threshold: 0.15 }).observe(who);

    modeBtns.forEach((b) => s.on(b, "click", () => {
      const m = b.dataset.mode ?? null;
      if (isMode(m) && m !== mode) { setMode(m, true); run(); }
    }));
    $$<HTMLButtonElement>(".who-step").forEach((b) => s.on(b, "click", () => { goTo(on + Number(b.dataset.step)); run(); }));

    // A mouse over the cards holds the person talking; in the grid, pointing at a card makes it talk.
    // A tap (or click) on any card, echoes included, brings that person forward.
    let swiped = false;
    all.forEach((c, i) => {
      s.on(c, "pointerenter", (e: PointerEvent) => { if (e.pointerType === "mouse" && mode === "grid" && i < n && i !== on) { on = i; place(); } });
      s.on(c, "click", () => { if (swiped) return; goTo(srcOf(i)); run(); });
    });
    s.on(who, "pointerenter", (e: PointerEvent) => { if (e.pointerType === "mouse") { hovering = true; run(); } });
    s.on(who, "pointerleave", (e: PointerEvent) => { if (e.pointerType === "mouse") { hovering = false; run(); } });
    // Swipe sideways on the ring or the carousel to move one person along.
    let x0: number | null = null;
    s.on(who, "pointerdown", (e: PointerEvent) => { x0 = mode === "grid" || mode === "table" ? null : e.clientX; swiped = false; });
    s.on(who, "pointerup", (e: PointerEvent) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 36) { swiped = true; goTo(on + (dx < 0 ? 1 : -1)); run(); }
    });
    s.on(who, "pointercancel", () => { x0 = null; });
    // The browser's own image drag would cancel a mouse swipe (and show a ghost photo).
    s.on(who, "dragstart", (e: Event) => e.preventDefault());
    // Table: a seat dragged in over the table (near the mic) makes that person talk; let go anywhere else
    // and it slides back to its place. A drag that moves is not also a tap.
    real.forEach((c, k) => {
      s.on(c, "pointerdown", (e: PointerEvent) => {
        if (mode !== "table" || seat || (e.pointerType === "mouse" && e.button !== 0)) return;
        seat = { k, id: e.pointerId, x: e.clientX, y: e.clientY, cx: parseFloat(c.style.getPropertyValue("--x")) || 0, cy: parseFloat(c.style.getPropertyValue("--y")) || 0, moved: false, touch: e.pointerType !== "mouse" };
        c.setPointerCapture?.(e.pointerId);
        s.clearInterval(timer); // the next person waits (else the seat would move off under the finger); run() restarts it
        timer = null;
      });
      s.on(c, "pointermove", (e: PointerEvent) => {
        if (!seat || seat.k !== k || e.pointerId !== seat.id) return;
        const dx = e.clientX - seat.x;
        const dy = e.clientY - seat.y;
        if (!seat.moved && Math.hypot(dx, dy) < 6) return;
        if (!seat.moved) {
          seat.moved = true;
          swiped = true; // (so the click that follows is not a tap)
          c.classList.add("no-tr", "is-dragged");
          hovering = true;
          run();
        }
        c.style.setProperty("--x", `${seat.cx + dx}px`);
        c.style.setProperty("--y", `${seat.cy + dy}px`);
      });
      const drop = (e: PointerEvent) => {
        if (!seat || seat.k !== k || e.pointerId !== seat.id) return;
        const was = endSeat();
        if (!was?.moved) { run(); return; }
        const g = table();
        const w = parseFloat(c.style.getPropertyValue("--w")) || g.sw;
        const sx = (parseFloat(c.style.getPropertyValue("--x")) || 0) + w / 2;
        const sy = (parseFloat(c.style.getPropertyValue("--y")) || 0) + w / 2;
        if (Math.hypot(sx - g.cx, sy - g.cy) < g.TR * 0.85 && k !== on) goTo(k);
        else place();
        run();
      };
      s.on(c, "pointerup", drop);
      // a drag the browser takes back is not a drop: the seat slides home
      s.on(c, "pointercancel", (e: PointerEvent) => {
        if (!seat || seat.k !== k || e.pointerId !== seat.id) return;
        endSeat();
        place();
        run();
      });
    });
    // With one person there is nobody to step to.
    if (n < 2) $$<HTMLElement>(".who-step").forEach((b) => { b.style.display = "none"; });

    // Pause stops the turning, the next-person timer and the drifting (WCAG 2.2.2).
    if (whoPause) {
      s.on(whoPause, "click", () => {
        paused = !paused;
        whoPause.setAttribute("aria-pressed", String(paused));
        whoPause.querySelector(".who-pause__label")!.textContent = paused ? "Play" : "Pause";
        who.classList.toggle("is-paused", paused);
        run();
      });
    }
    let rz = false;
    const remeasure = () => { if (!rz) { rz = true; s.raf(() => { rz = false; wg = null; place(); }); } };
    s.on(window, "resize", remeasure);
    // the question's height on phones (and the grid) depend on the web font, which can arrive after this runs
    document.fonts?.ready.then(() => {
      if (s.signal.aborted) return;
      nowMax = null;
      gridCache = null;
      remeasure();
    });
    // a scrollbar appearing changes the width without a window resize
    let seenW = who.clientWidth;
    const ro = new ResizeObserver(() => { if (who.clientWidth !== seenW) { seenW = who.clientWidth; remeasure(); } });
    ro.observe(view);
    s.signal.addEventListener("abort", () => ro.disconnect());
  }

  /* ---------- how it works: a pinned scene for each step (how.ts) ---------- */
  initHow(s);

  /* ---------- packages: one stage, a package at a time (packs.ts) ---------- */
  initPacks(s);

  /* ---------- your names on it: the drive in 3D, engraved as you type (keep.ts) ---------- */
  initKeep(s);

  /* ---------- the quieter sections' small touches: leaning buttons, settling perks, inked answers (touches.ts) ---------- */
  initTouches(s);

  /* ---------- questions ---------- */
  // Phones: each question opens and closes on its own. Wide screens show a paper card with one
  // answer at a time on its right leaf, so there exactly one is open (the first until one is picked)
  // and the up and down arrows move through the questions.
  const qaBtns = $$<HTMLButtonElement>(".qa > button");
  const qaCard = $(".qas");
  const wideQa = window.matchMedia("(min-width: 900px)");
  const setQa = (b: HTMLButtonElement, open: boolean) => {
    b.parentElement!.classList.toggle("is-open", open);
    b.setAttribute("aria-expanded", String(open));
  };
  const onlyQa = (keep: HTMLButtonElement) => qaBtns.forEach((b) => setQa(b, b === keep));
  const fitQa = () => {
    if (!wideQa.matches || !qaBtns.length) return;
    onlyQa(qaBtns.find((b) => b.getAttribute("aria-expanded") === "true") ?? qaBtns[0]);
  };
  qaBtns.forEach((b, i) => {
    s.on(b, "click", () => {
      if (wideQa.matches) onlyQa(b);
      else setQa(b, b.getAttribute("aria-expanded") !== "true");
    });
    s.on(b, "keydown", (e: KeyboardEvent) => {
      if (!wideQa.matches || (e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const next = qaBtns[(i + (e.key === "ArrowDown" ? 1 : -1) + qaBtns.length) % qaBtns.length];
      next.focus();
      onlyQa(next);
    });
  });
  s.on(wideQa, "change", fitQa);
  fitQa();
  // the pencil ring draws itself the first time the card comes into view
  if (qaCard) {
    const cardIO = s.io((entries) => entries.forEach((e) => { if (e.isIntersecting) { qaCard.classList.add("is-seen"); cardIO.unobserve(qaCard); } }), { rootMargin: "0px 0px -25% 0px" });
    cardIO.observe(qaCard);
  }
}
