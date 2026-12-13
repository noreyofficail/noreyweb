/* Home page behaviour: scroll scenes, tiles, the people (ring / carousel / grid), package paddles, questions.
   The markup (word spans, drawings, dots, waveform) is rendered on the server; this only animates it. */
import { $, $$, clamp, prefersReduced, sceneProgress, type Scope } from "./scope";
import { reveal } from "./site";
import { closeStage, dropStage, openStage, stageTier, stillFromNowOn } from "../stage/engine";
import { mountStills, type Stills } from "../stage/stills";

export function initHome(s: Scope) {
  const reduce = prefersReduced();

  /* ---------- scroll-driven scenes ---------- */
  const well = $(".well");
  const wellHost = $<HTMLElement>(".well__stage");
  const voicesEl = $(".voices");
  const voices = $$(".voice");
  const dots = $$(".voices__dots i");
  const howList = $(".how__steps");
  const hsteps = $$(".hstep");
  const hero = $(".hero");
  const claimEl = $(".claim");
  const claimWords = $$(".claim .w2");
  const plannersImg = $<HTMLElement>(".planners > .pwall");

  /* The 3D studio at the top (stage/stage-scene.ts). The stylesheet already shows the pinned dusk
     garden when scripts run and motion is allowed; if the scene can't be drawn, .hero--flat puts the
     photo back. Caption i shows while the scroll is inside SHOT_WIN[i] (matching the scene's KEYS). */
  const stageHost = $(".hero__stage");
  const shots = $$(".hero__shot");
  const frameEl = $(".hero__frame");
  const tc = $(".hero__tc");
  const hudActs = $$(".hud__acts li");
  const hudAct = $(".hud__lbl em");
  const rolls = $$<HTMLElement>(".hud__digits .roll");
  const SHOT_WIN: [number, number][] = [[0.19, 0.36], [0.5, 0.67], [0.72, 0.85], [0.92, 2]];
  let stage: { setProgress(p: number): void; stop(): void } | null = null;
  let stills: Stills | null = null; // the set as pictures, where the 3D can't run (stage/stills.ts)
  const loadEl = $(".hero__load");
  const loadPct = $(".hero__load b");
  let wellScene: { setProgress(p: number): void; stop(): void } | null = null;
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

    if (!reduce && well) {
      const p = sceneProgress(well);
      well.style.setProperty("--t", clamp((p - 0.8) / 0.14).toFixed(3));
      wellScene?.setProgress(p);
    }

    if (!reduce && voicesEl && voices.length) {
      const p = sceneProgress(voicesEl);
      const n = voices.length;
      const seg = Math.min(n - 1, Math.floor(p * n));
      const local = p * n - seg;
      voices.forEach((v, i) => {
        v.classList.toggle("is-on", i === seg);
        const words = $$(".w", v);
        // how far this voice has been said: its words light and its photo develops together
        const said = i < seg ? 1 : i > seg ? 0 : clamp(local / 0.7);
        v.style.setProperty("--dev", said.toFixed(3));
        const lit = Math.round(said * words.length);
        words.forEach((w, k) => w.classList.toggle("lit", k < lit));
        v.classList.toggle("is-said", i === seg && local > 0.74);
      });
      dots.forEach((d, i) => d.classList.toggle("on", i === seg));
    }

    if (claimEl && claimWords.length) {
      const r = claimEl.getBoundingClientRect();
      const f = reduce ? 1 : clamp((vh * 0.92 - r.top) / (vh * 0.5));
      const lit = Math.round(f * claimWords.length);
      claimWords.forEach((w, k) => w.classList.toggle("lit", k < lit));
    }

    if (!reduce && plannersImg?.parentElement) {
      const r = plannersImg.parentElement.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        const p = (vh - r.top) / (vh + r.height);
        plannersImg.style.translate = `0 ${((p - 0.5) * -10).toFixed(2)}%`;
      }
    }

    // How it works: the wave between steps draws as the list scrolls through the screen;
    // a step lights up when the wave reaches it. (--f = how much of the wave after step i is drawn.)
    if (!reduce && howList && hsteps.length) {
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
        // the big read-out: each digit is a strip of 0-9 rolled to its number
        hms.join("").split("").forEach((dg, k) => rolls[k]?.style.setProperty("--d", dg));
      }
      // which act the camera is in (the captions' windows, and the opening before them)
      const act = SHOT_WIN.reduce((n, [a], i) => (p >= a ? i + 1 : n), 0);
      hudActs.forEach((li, i) => li.classList.toggle("is-on", i === act));
      if (hudAct && hudActs[act]) {
        const label = `Act ${String(act + 1).padStart(2, "0")} / ${hudActs[act].lastChild?.textContent ?? ""}`;
        if (hudAct.textContent !== label) hudAct.textContent = label;
      }
      hero.style.setProperty("--sp", p.toFixed(4));
      // The stage is dark until it turns white at the end. The bar reads its tone on scroll, possibly
      // before this frame ran, so when the tone flips it is asked again on the next frame.
      if (hero.hasAttribute("data-dark") !== p < 0.9) {
        hero.toggleAttribute("data-dark", p < 0.9);
        s.raf(() => window.dispatchEvent(new Event("scroll")));
      }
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
          // shown once the figures and the guests' photo are in (the scene stops waiting 6–15 s after its
          // first frame); a stage kept from an earlier visit is usually ready already, and shows at once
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

  /* The photo well (stage/well-scene.ts), built when the section comes within a screen of view.
     Until then, and if it can't be drawn (.well--flat), the drifting photo wall shows instead. */
  if (!reduce && well && wellHost && getComputedStyle(wellHost).display !== "none") {
    let asked = false;
    const near = s.io(
      ([e]) => {
        if (!e.isIntersecting || asked) return;
        asked = true;
        near.disconnect();
        let photos: { src: string; w: number; h: number }[] = [];
        try {
          photos = JSON.parse(wellHost.dataset.photos || "[]");
        } catch {
          photos = [];
        }
        import("../stage/well-scene")
          .then(({ mountWell }) => {
            if (s.signal.aborted) return;
            wellScene = mountWell(wellHost, photos);
            onScroll();
            s.timeout(() => well.classList.add("well--live"), 120);
          })
          .catch(() => well.classList.add("well--flat"));
      },
      { rootMargin: "100% 0px" },
    );
    near.observe(well);
    s.signal.addEventListener("abort", () => {
      wellScene?.stop();
      wellScene = null;
    });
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
  const cap = $(".phone__cap");
  const caps: string[] = (() => {
    try {
      return JSON.parse(cap?.dataset.caps || "[]");
    } catch {
      return [];
    }
  })();
  let capI = 0;
  let capTimer: number | null = null;
  const viewIO = s.io(
    (entries) => entries.forEach((e) => {
      e.target.classList.toggle("in-view", e.isIntersecting);
      if (reduce) return;
      if (e.target.classList.contains("tile--episode") && waveBars.length) {
        s.clearInterval(headTimer);
        headTimer = e.isIntersecting ? s.interval(() => { head = (head + 1) % waveBars.length; drawHead(); }, 280) : null;
      }
      if (e.target.classList.contains("tile--clips") && cap && caps.length > 1) {
        s.clearInterval(capTimer);
        capTimer = e.isIntersecting
          ? s.interval(() => {
              cap.classList.add("swap");
              s.timeout(() => { capI = (capI + 1) % caps.length; cap.textContent = caps[capI]; cap.classList.remove("swap"); }, 300);
            }, 2200)
          : null;
      }
    }),
    { threshold: 0.35 },
  );
  $$(".tile").forEach((t) => viewIO.observe(t));

  reveal(s, ".eyebrow, .sec-title, .sec-sub, .packs__head .textlink, .tile, .plans, .compare__title, .compare__table, .packs__note, .perks li, .planners .pill, .qa, .final h2, .final p, .final .pill");

  /* ---------- who sits down: the same cards as a tilted wall, a turning ring, a flat carousel or a grid ----------
     One person "talks" at a time (gold ring, moving voice bars, their question). The picker morphs the
     cards from one layout to the next; arrows, a swipe or a tap move to another person. */
  const who = $(".who");
  // Copies left by an earlier run (React runs effects twice in development) are cleared first.
  if (who) $$(".who__card--echo", who).forEach((e) => e.remove());
  const real = who ? $$(".who__card", who) : [];
  if (who && real.length) {
    type Mode = "wall" | "ring" | "flat" | "grid";
    const n = real.length;
    const modeBtns = $$<HTMLButtonElement>(".who-mode");
    const whoPause = $(".who-pause");
    const isMode = (m: string | null): m is Mode => m === "wall" || m === "ring" || m === "flat" || m === "grid";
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

    const place = () => {
      const W = who.clientWidth;
      let H = 0;
      all.forEach((c, i) => c.classList.toggle("is-on", i === on));
      // on the wall, every copy of the person talking lights up too
      all.forEach((c, i) => c.classList.toggle("is-same", mode === "wall" && i !== on && srcOf(i) === on));
      nowBox?.classList.toggle("is-shown", mode === "wall");
      if (mode === "wall") {
        const g = (wg = wall());
        who.style.setProperty("--clip-r", g.phone ? "calc(100% + 50vw)" : `${g.Rt}px`);
        who.style.setProperty("--clip-b", `${g.H0}px`);
        if (nowBox) {
          nowBox.classList.toggle("who-now--desk", !g.phone);
          nowBox.style.left = `${who.offsetLeft + (g.phone ? 0 : W * 0.62)}px`;
          nowBox.style.width = `${g.phone ? W : W * 0.36}px`;
          nowBox.style.top = `${who.offsetTop + (g.phone ? g.H0 + 18 : g.H0 / 2)}px`;
        }
        H = g.phone ? g.H0 + 18 + nowHeight(W) + 8 : g.H0;
        wallSet(g);
        if (shown !== on) {
          fillNow(on);
          if (shown !== -1 && !reduce) nowIn?.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: "cubic-bezier(.2,.7,.2,1)" });
          shown = on;
        }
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
      if (mode === "flat" || mode === "grid") {
        all.forEach((c, i) => {
          if (i < n) return;
          const src = real[srcOf(i)];
          const g = (k: string) => parseFloat(src.style.getPropertyValue(`--${k}`)) || 0;
          set(c, { x: g("x"), y: g("y"), w: g("w"), h: g("h"), rz: g("rz"), ry: g("ry"), s: 0.8, o: 0, z: 0 });
        });
      }
      who.style.setProperty("--stage-h", `${Math.ceil(H)}px`);
      if (all.some((c) => c.classList.contains("no-tr"))) s.raf(() => s.raf(() => all.forEach((c) => c.classList.remove("no-tr"))));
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
    const setMode = (m: Mode, animate: boolean) => {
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
    s.on(who, "pointerdown", (e: PointerEvent) => { x0 = mode === "grid" ? null : e.clientX; swiped = false; });
    s.on(who, "pointerup", (e: PointerEvent) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 36) { swiped = true; goTo(on + (dx < 0 ? 1 : -1)); run(); }
    });
    s.on(who, "pointercancel", () => { x0 = null; });
    // The browser's own image drag would cancel a mouse swipe (and show a ghost photo).
    s.on(who, "dragstart", (e: Event) => e.preventDefault());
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

  /* ---------- packages: paddles step through the lineup on phones ---------- */
  const plansEl = $(".plans");
  if (plansEl) {
    const cards = $$(".plan", plansEl);
    const paddles = $$("[data-pdir]");
    const updPaddles = () => {
      const max = plansEl.scrollWidth - plansEl.clientWidth - 2;
      // aria-disabled rather than disabled, so a focused paddle keeps keyboard focus at the end of the row.
      paddles.forEach((b) => b.setAttribute("aria-disabled", String(Number(b.dataset.pdir) < 0 ? plansEl.scrollLeft <= 2 : plansEl.scrollLeft >= max)));
    };
    paddles.forEach((b) =>
      s.on(b, "click", () => {
        if (b.getAttribute("aria-disabled") === "true" || cards.length < 2) return;
        const step = cards[1].offsetLeft - cards[0].offsetLeft;
        plansEl.scrollBy({ left: Number(b.dataset.pdir) * step, behavior: reduce ? "auto" : "smooth" });
      }),
    );
    let padTick = false;
    s.on(plansEl, "scroll", () => { if (!padTick) { padTick = true; s.raf(() => { padTick = false; updPaddles(); }); } }, { passive: true });
    s.on(window, "resize", updPaddles);
    updPaddles();
    const seenIO = s.io((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-seen"); seenIO.unobserve(e.target); } }), { threshold: 0.25 });
    seenIO.observe(plansEl);
  }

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
