/* How it works, as scenes (sections.tsx HowSection, site.css .how--stage). Each step pins for a while and its
   progress through the pin (--p) drives its scene: the question cards fan out (a tap deals the next), the
   venue's plan draws and its quiet corner lights, the conversation records (a canvas of two voices; holding
   it speaks up), the takes are cut into one episode and go onto the drive. Not where motion is reduced,
   nor on screens under 600 px tall (a phone on its side), where a pinned scene can't fit: the timeline
   shows instead. */
import { $, $$, clamp, prefersReduced, type Scope } from "./scope";

export function initHow(s: Scope) {
  const sec = $<HTMLElement>(".how");
  const list = sec ? $<HTMLElement>(".how__steps", sec) : null;
  if (!sec || !list || prefersReduced()) return;
  const steps = $$<HTMLElement>(".hstep", list);
  if (!steps.length) return;
  const tall = matchMedia("(min-height: 600px)");
  const stage = () => {
    sec.classList.toggle("how--stage", tall.matches);
    measureDeck();
    onScroll();
  };
  s.signal.addEventListener("abort", () => sec.classList.remove("how--stage"));

  /* ---------- 1. the deck ---------- */
  const deck = $<HTMLElement>(".deck", sec);
  const cards = deck ? $$<HTMLElement>(".qcard", deck) : [];
  const order = cards.map((_, i) => i);
  let fan = -1;
  // how far apart the cards fan: up to 62 px a step, less where the column is narrow (phones), so the
  // outer cards, tilt included, end at most 12 px past the scene's edge (measured on load and resize)
  let spread = 62;
  function measureDeck() {
    if (!deck) return;
    const half = (deck.parentElement?.clientWidth ?? 0) / 2;
    spread = clamp((half + 12 - deck.offsetWidth / 2 - deck.offsetHeight * 0.12) / 2, 14, 62);
  }
  const layDeck = () => {
    if (!deck || fan < 0) return;
    const tilt = 7 * (spread / 62);
    order.forEach((ci, j) => {
      // the front card straight, the rest fanned out behind it, left and right in turn
      const level = Math.ceil(j / 2);
      const side = j === 0 ? 0 : j % 2 ? -1 : 1;
      const tx = side * spread * level * fan;
      const ty = level * 10 * fan + j * 2 * (1 - fan);
      const rot = side * tilt * level * fan;
      cards[ci].style.setProperty("--tf", `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`);
      cards[ci].style.zIndex = String(cards.length - j);
    });
  };
  if (deck && cards.length > 1) {
    s.on(deck, "click", () => {
      order.push(order.shift()!);
      layDeck();
    });
  }

  /* ---------- 3. the recording ---------- */
  const rec = $<HTMLElement>(".rec", sec);
  const canvas = rec ? $<HTMLCanvasElement>(".rec__wave", rec) : null;
  const clock = rec ? $<HTMLElement>(".rec__time", rec) : null;
  const names = rec ? $$<HTMLElement>(".rec__lanes span", rec) : [];
  let speaking = -1;
  const g = canvas?.getContext("2d") ?? null;
  const BARS = 64;
  const lanes = [new Array<number>(BARS).fill(0.05), new Array<number>(BARS).fill(0.05)];
  let loud = false;
  let recOn = false;
  let recRaf = 0;
  let lastPush = 0;
  let recT = 0;
  let lastNow = 0;
  if (rec) {
    s.on(rec, "pointerdown", (e: PointerEvent) => {
      if (e.button === 0) loud = true; // (not a right click)
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) s.on(rec, ev, () => (loud = false));
  }
  const drawRec = (now: number) => {
    recRaf = 0;
    if (!g || !canvas || !recOn) return;
    const dt = lastNow ? Math.min(100, now - lastNow) : 16;
    lastNow = now;
    recT += dt / 1000;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    // a new bar every 60 ms: whoever is talking (they take turns; holding it, the guest), the other quiet
    if (now - lastPush > 60) {
      lastPush = now;
      const t = recT;
      const speaker = loud ? 0 : Math.floor(t / 3.4) % 2;
      if (speaker !== speaking) {
        speaking = speaker;
        names.forEach((n, k) => n.classList.toggle("is-on", k === speaker));
      }
      const syll = Math.abs(Math.sin(t * 8.7) * Math.sin(t * 3.1 + 1.2));
      const phrase = clamp(0.5 + 0.6 * Math.sin(t * 1.3));
      lanes.forEach((lane, k) => {
        const v = k === speaker ? (0.18 + 0.82 * syll) * phrase * (loud ? 1.35 : 1) : 0.04 + 0.03 * Math.abs(Math.sin(t * 5 + k));
        lane.push(clamp(v, 0.03, 1));
        lane.shift();
      });
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const bw = w / BARS;
    lanes.forEach((lane, k) => {
      // each lane's name sits in the top tenth of its half (site.css .rec__lanes), its bars below it
      const mid = h * (k ? 0.8 : 0.3);
      const room = h * 0.18;
      lane.forEach((v, i) => {
        const bh = Math.max(2, v * room * 2);
        g.fillStyle = v > 0.12 ? `rgba(255, 255, 255, ${0.45 + 0.55 * (i / BARS)})` : "rgba(255, 255, 255, .22)";
        g.fillRect(i * bw + bw * 0.2, mid - bh / 2, bw * 0.6, bh);
      });
    });
    // the clock runs fast: a whole conversation in a minute or so
    if (clock) {
      const secs = Math.floor(recT * 47);
      const hh = String(Math.floor(secs / 3600)).padStart(2, "0");
      const mm = String(Math.floor(secs / 60) % 60).padStart(2, "0");
      const ss = String(secs % 60).padStart(2, "0");
      clock.textContent = `${hh}:${mm}:${ss}`;
    }
    recRaf = requestAnimationFrame(drawRec);
  };
  if (rec) {
    const io = s.io(([e]) => {
      recOn = e.isIntersecting;
      if (recOn && !recRaf) {
        lastNow = 0;
        recRaf = requestAnimationFrame(drawRec);
      }
    });
    io.observe(rec);
    s.signal.addEventListener("abort", () => {
      recOn = false;
      if (recRaf) cancelAnimationFrame(recRaf);
    });
  }

  /* ---------- the scroll: each step's progress through its pin ---------- */
  const deckStep = deck?.closest<HTMLElement>(".hstep") ?? null;
  let ticking = false;
  const frame = () => {
    ticking = false;
    if (!sec.classList.contains("how--stage")) return;
    const vh = innerHeight;
    // every step measured first, then everything written (no layout in between)
    const rects = steps.map((li) => li.getBoundingClientRect());
    steps.forEach((li, i) => {
      const r = rects[i];
      // on screen at all: its looping bits (the guests' walk) run only then
      li.classList.toggle("is-near", r.bottom > 0 && r.top < vh);
      if (r.bottom < -vh || r.top > vh * 2) return;
      // --e: the step coming in from the bottom of the screen (0) to its top (1); --p: through its pin
      const e = clamp(1 - r.top / vh);
      const p = clamp(-r.top / Math.max(1, r.height - vh));
      li.style.setProperty("--e", e.toFixed(3));
      li.style.setProperty("--p", p.toFixed(3));
      if (li === deckStep) {
        const f = clamp(p * 2.6);
        if (Math.abs(f - fan) > 0.004) {
          fan = f;
          layDeck();
        }
      }
    });
  };
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    s.raf(frame);
  };
  s.on(window, "scroll", onScroll, { passive: true });
  s.on(window, "resize", () => {
    measureDeck();
    layDeck();
    onScroll();
  });
  s.on(tall, "change", stage);
  stage();
}
