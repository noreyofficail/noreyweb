/* Package page behaviour: hero drawing, count-up numbers, photo opening, the day line. */
import { $, $$, clamp, easeOut, prefersReduced, sceneProgress, type Scope } from "./scope";
import { reveal } from "./site";

export function initPackage(s: Scope) {
  const reduce = prefersReduced();

  // The hero drawing starts once it is on screen (review r11 #5).
  const heroRig = $(".phero__rig");
  if (heroRig) {
    const io = s.io(([e]) => { if (e.isIntersecting) { heroRig.classList.add("is-on"); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(heroRig);
  }

  // Small drawings in "Which Norey" place their cameras once they are seen.
  const seenIO = s.io((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-seen"); seenIO.unobserve(e.target); } }), { threshold: 0.3 });
  $$(".mini__art").forEach((el) => seenIO.observe(el));

  // On phones the cards swipe; start centred on the one being viewed.
  const row = $(".lineup__row");
  const here = $(".mini--here");
  if (row && here && row.scrollWidth > row.clientWidth + 4) row.scrollLeft = here.offsetLeft - row.offsetLeft - (row.clientWidth - here.offsetWidth) / 2;

  /* ---------- numbers count up when they arrive (screen readers already have the value) ---------- */
  const countUp = (el: HTMLElement) => {
    const to = Number(el.dataset.count);
    if (reduce || !to) { el.textContent = String(to); return; }
    const t0 = performance.now();
    const dur = 1400;
    const step = (now: number) => {
      const k = clamp((now - t0) / dur);
      el.textContent = String(Math.round(to * easeOut(k)));
      if (k < 1) s.raf(step);
    };
    s.raf(step);
  };
  const nums = $$("[data-count]");
  if (!reduce) nums.forEach((el) => { el.textContent = "0"; });
  const countIO = s.io((entries) => entries.forEach((e) => { if (e.isIntersecting) { countUp(e.target as HTMLElement); countIO.unobserve(e.target); } }), { threshold: 0.6 });
  nums.forEach((el) => countIO.observe(el));

  /* ---------- scroll scenes: photo opens, the day line fills ---------- */
  const film = $(".pfilm");
  const day = $(".pday__list");
  const daySteps = $$(".pday__step");
  let tick = false;
  const frame = () => {
    tick = false;
    if (!reduce && film) {
      const p = sceneProgress(film);
      const e = easeOut(clamp(p / 0.62));
      const wide = innerWidth >= 900;
      film.style.setProperty("--ix", ((wide ? 22 : 8) * (1 - e)).toFixed(3));
      film.style.setProperty("--iy", ((wide ? 14 : 18) * (1 - e)).toFixed(3));
      film.style.setProperty("--r", (2 * (1 - e)).toFixed(2));
      film.style.setProperty("--p", e.toFixed(3));
      film.style.setProperty("--t", clamp((p - 0.55) / 0.28).toFixed(3));
    }
    if (day) {
      const r = day.getBoundingClientRect();
      const f = reduce ? 1 : clamp((innerHeight * 0.7 - r.top) / (r.height || 1));
      day.style.setProperty("--fill", f.toFixed(3));
      const wide = innerWidth >= 900;
      daySteps.forEach((li, i) => {
        const at = wide ? i / daySteps.length : li.offsetTop / (day.offsetHeight || 1);
        li.classList.toggle("is-on", f >= at - 0.01);
      });
    }
  };
  const onScroll = () => { if (!tick) { tick = true; s.raf(frame); } };
  s.on(window, "scroll", onScroll, { passive: true });
  s.on(window, "resize", onScroll);
  frame();

  reveal(s, ".eyebrow, .sec-title, .head .textlink, .stat, .incl__item, .incl__not, .pday__step, .mini, .final h2, .final p, .final .pill");
}
