/* The packages stage (sections.tsx PackagesSection). Picking a package, by its name or by how long you
   want to record, shows its details, floods the stage with its colour from where you picked it, swaps
   the giant name, runs its price in, and tells the 3D set how many cameras to stand round the mic
   (stage/mic-scene.ts, scene "set"). The 3D is built when the stage comes within a screen of view;
   where it can't run (the still tier, reduced motion, no WebGL) the drawn rig of the package shows. */
import { duration } from "@/lib/packages";
import type { Stage } from "../stage/mic-scene";
import { stageTier } from "../stage/engine";
import { $, $$, clamp, prefersReduced, type Scope } from "./scope";

const TONE_BG: Record<string, string> = { paper: "var(--paper)", slate: "var(--slate)", gold: "var(--greige)" };
/* data-tone: the words' colours, changed at once; data-ground: the stage's colour, once the flood has covered it */

export function initPacks(s: Scope) {
  const root = $<HTMLElement>(".pset");
  if (!root) return;
  const reduce = prefersReduced();
  const tabs = $$<HTMLButtonElement>(".pset__tab", root);
  const plans = $$<HTMLElement>(".pset__plans .plan", root);
  const rigs = $$<HTMLElement>(".pset__rig", root);
  const giant = $<HTMLElement>(".pset__giant", root);
  const flood = $<HTMLElement>(".pset__flood", root);
  const host = $<HTMLElement>(".pset__stage", root);
  const len = $<HTMLInputElement>("#pset-len", root);
  const out = $<HTMLOutputElement>(".pset__out", root);
  if (!tabs.length || tabs.length !== plans.length) return;

  // with the script, one package shows at a time (without it, all of them, one after another)
  let on = Math.max(0, plans.findIndex((p) => p.hasAttribute("data-on")));
  plans.forEach((p, i) => (p.hidden = i !== on));
  let stage: Stage | null = null;
  const facts = (i: number) => ({ cams: Number(tabs[i].dataset.cams) || 1, gimbal: tabs[i].dataset.gimbal === "1", rec: Number(tabs[i].dataset.rec) || 0 });

  /** the price counts its digits in, the way a reading settles */
  const runIn = (el: HTMLElement | null) => {
    if (!el || reduce) return;
    const final = el.dataset.final ?? el.textContent ?? "";
    el.dataset.final = final;
    const t0 = performance.now();
    const tick = () => {
      const k = clamp((performance.now() - t0) / 520);
      const settled = Math.floor(k * final.length);
      el.textContent = Array.from(final, (ch, j) => (j < settled || !/\d/.test(ch) ? ch : String((Math.random() * 10) | 0))).join("");
      if (k < 1) s.raf(tick);
      else el.textContent = final;
    };
    tick();
  };

  /** the stage's ground, flooded with the new colour from (x, y) inside it */
  const floodFrom = (tone: string, x: number, y: number) => {
    const bg = TONE_BG[tone] ?? TONE_BG.paper;
    if (reduce || !flood || !flood.animate) {
      root.dataset.tone = root.dataset.ground = tone;
      return;
    }
    const r = root.getBoundingClientRect();
    const far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    flood.style.background = bg;
    flood.getAnimations().forEach((a) => a.cancel());
    const a = flood.animate(
      [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }],
      { duration: 760, easing: "cubic-bezier(.6, 0, .25, 1)", fill: "forwards" },
    );
    root.dataset.tone = tone; // the words change with it
    a.onfinish = () => {
      root.dataset.ground = tone;
      a.cancel();
    };
  };

  const choose = (i: number, from?: { x: number; y: number }) => {
    if (i === on || i < 0 || i >= tabs.length) return;
    on = i;
    tabs.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    plans.forEach((p, k) => (p.hidden = k !== i));
    rigs.forEach((g, k) => g.toggleAttribute("data-on", k === i));
    const r = root.getBoundingClientRect();
    const b = tabs[i].getBoundingClientRect();
    const at = from ?? { x: b.left + b.width / 2 - r.left, y: b.top + b.height / 2 - r.top };
    floodFrom(tabs[i].dataset.tone || "paper", at.x, at.y);
    if (giant) {
      giant.textContent = tabs[i].dataset.name || "";
      if (!reduce) giant.animate?.([{ translate: "0 18%", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 620, easing: "cubic-bezier(.2, .9, .25, 1.15)" });
    }
    runIn($<HTMLElement>(".plan__num", plans[i]));
    const f = facts(i);
    stage?.choose?.(f.cams, f.gimbal);
  };

  tabs.forEach((b, i) =>
    s.on(b, "click", (e: MouseEvent) => {
      const r = root.getBoundingClientRect();
      // a click floods from the pointer; a key press from the button's middle
      const at = e.detail ? { x: e.clientX - r.left, y: e.clientY - r.top } : undefined;
      choose(i, at);
      if (len) {
        len.value = String(facts(i).rec);
        len.setAttribute("aria-valuetext", duration(facts(i).rec));
        if (out) out.textContent = duration(facts(i).rec);
      }
    }),
  );

  // how long: the smallest package that records that long (or the longest one there is)
  if (len) {
    s.on(len, "input", () => {
      const v = Number(len.value);
      len.setAttribute("aria-valuetext", duration(v)); // (read out as "2 hours", not "120")
      if (out) out.textContent = duration(v);
      const fits = tabs.map((_, i) => i).filter((i) => facts(i).rec >= v).sort((a, b) => facts(a).rec - facts(b).rec)[0];
      const i = fits ?? tabs.length - 1;
      if (i === on) return;
      // from the slider's thumb
      const r = root.getBoundingClientRect();
      const lr = len.getBoundingClientRect();
      const k = (v - Number(len.min)) / Math.max(1, Number(len.max) - Number(len.min));
      choose(i, { x: lr.left + lr.width * k - r.left, y: lr.top + lr.height / 2 - r.top });
    });
  }

  // phones: the set stands under the heading, however many lines it takes (site.css --head-h)
  const head = $<HTMLElement>(".packs__head", root);
  if (head) {
    const ro = new ResizeObserver(() => root.style.setProperty("--head-h", `${head.offsetHeight}px`));
    ro.observe(head);
    s.signal.addEventListener("abort", () => ro.disconnect());
  }

  /* ---------- the 3D set ---------- */
  if (!host || reduce || getComputedStyle(host).display === "none") return;
  const { tier, fixed } = stageTier();
  if (tier === "still") return;
  const flat = () => {
    stage?.stop();
    stage = null;
    root.classList.remove("pset--live");
  };
  const progress = () => {
    // from the stage's top at the bottom of the screen to its bottom at the top
    const r = root.getBoundingClientRect();
    return clamp((innerHeight - r.top) / (innerHeight + r.height));
  };
  let ticking = false;
  const onScroll = () => {
    if (ticking || !stage) return;
    ticking = true;
    s.raf(() => {
      ticking = false;
      stage?.setProgress(progress());
    });
  };
  let asked = false;
  const near = s.io(
    ([e]) => {
      if (!e.isIntersecting || asked) return;
      asked = true;
      near.disconnect();
      import("../stage/mic-scene")
        .then(({ mountStage }) => mountStage(host, { still: false, tier, fixed, hooks: { slow: flat }, scene: "set" }))
        .then((st) => {
          if (s.signal.aborted) return st.stop();
          stage = st;
          const f = facts(on);
          st.choose?.(f.cams, f.gimbal);
          st.setProgress(progress());
          st.ready.then(() => {
            if (stage === st) root.classList.add("pset--live");
          });
        })
        .catch(flat); // no WebGL (the renderer throws) or the file failed to load
    },
    { rootMargin: "100% 0px" },
  );
  near.observe(root);
  s.on(window, "scroll", onScroll, { passive: true });
  s.signal.addEventListener("abort", () => {
    stage?.stop();
    stage = null;
    root.classList.remove("pset--live");
  });
}
