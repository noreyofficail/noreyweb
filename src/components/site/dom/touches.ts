/* Small touches for the quieter sections (none where motion is reduced):
   - the booking buttons of the planners and the close lean toward a mouse pointer that comes near;
   - the planners' perks settle their headlines letter by letter, once, as they come into view;
   - an answer to a question is inked in a word at a time as it opens (site.css .qa__a .w). */
import { $, $$, clamp, prefersReduced, type Scope } from "./scope";

export function initTouches(s: Scope) {
  if (prefersReduced()) return;
  magnets(s, $$<HTMLElement>(".planners .pill, .final .pill"));
  settle(s, $<HTMLElement>(".perks"));
  ink(s);
}

function magnets(s: Scope, els: HTMLElement[]) {
  if (!els.length || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  els.forEach((el) => el.classList.add("magnet"));
  let px = -1e4;
  let py = -1e4;
  let queued = false;
  const pull = () => {
    queued = false;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const dx = px - (r.left + r.width / 2);
      const dy = py - (r.top + r.height / 2);
      // within 48 px of its edge, it leans a quarter of the way toward the pointer (at most 10 px)
      const near = Math.abs(dx) < r.width / 2 + 48 && Math.abs(dy) < r.height / 2 + 48;
      el.style.setProperty("--mx", `${near ? clamp(dx * 0.25, -10, 10).toFixed(1) : 0}px`);
      el.style.setProperty("--my", `${near ? clamp(dy * 0.3, -8, 8).toFixed(1) : 0}px`);
    }
  };
  s.on(window, "pointermove", (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    px = e.clientX;
    py = e.clientY;
    if (!queued) {
      queued = true;
      s.raf(pull);
    }
  }, { passive: true });
  // the page moving under a still pointer: lean again from where the pointer now is over it
  s.on(window, "scroll", () => {
    if (px > -1e4 && !queued) {
      queued = true;
      s.raf(pull);
    }
  }, { passive: true });
  s.on(document, "pointerleave", () => {
    px = py = -1e4;
    pull();
  });
}

const GLYPHS = "ABCDEFGHJKLMNOPRSTUVWXYZ0123456789";

function settle(s: Scope, list: HTMLElement | null) {
  if (!list) return;
  const heads = $$<HTMLElement>("b", list);
  if (!heads.length) return;
  // leaving the page mid-scramble: each headline back to its own words (the page's markup may be kept)
  const finals = heads.map((b) => b.textContent ?? "");
  s.signal.addEventListener("abort", () => heads.forEach((b, i) => {
    if (b.textContent === finals[i] && !b.style.height) return;
    b.textContent = finals[i];
    b.style.removeProperty("height");
    b.style.removeProperty("overflow");
  }));
  const run = () => {
    // turning letters are wider or narrower than the real ones, so a headline could jump between one line
    // and two while it settles (and the page below with it): each holds its final height until it is done
    const tall = heads.map((b) => b.offsetHeight);
    heads.forEach((b, i) => {
      const final = b.textContent ?? "";
      b.style.height = `${tall[i]}px`;
      b.style.overflow = "hidden"; // capitals only (site.css .perks b), so nothing of the real letters is cut
      // while the letters settle, screen readers get the words whole from a copy only they get
      const said = document.createElement("span");
      said.className = "sr-only";
      said.textContent = final;
      const shown = document.createElement("span");
      shown.setAttribute("aria-hidden", "true");
      shown.textContent = final;
      b.replaceChildren(said, shown);
      const t0 = performance.now() + i * 160;
      let k = 0;
      const tick = () => {
        // a few times a second at most, so it reads as letters turning over rather than noise
        const p = clamp((performance.now() - t0) / 700);
        if (++k % 3 === 0 || p >= 1) {
          const done = Math.floor(p * final.length);
          shown.textContent = Array.from(final, (ch, j) => (j < done || /\s/.test(ch) ? ch : GLYPHS[(j * 7 + k) % GLYPHS.length])).join("");
        }
        if (p < 1) s.raf(tick);
        else {
          b.textContent = final;
          b.style.removeProperty("height");
          b.style.removeProperty("overflow");
        }
      };
      s.raf(tick);
    });
  };
  const io = s.io((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { rootMargin: "0px 0px -20% 0px" });
  io.observe(list);
}

function ink(s: Scope) {
  // each answer's words in spans (the text itself unchanged), numbered for the stagger; done once
  const split = (p: HTMLElement) => {
    if (p.dataset.inked !== undefined) return;
    p.dataset.inked = "";
    let k = 0;
    const words = (p.textContent ?? "").split(/(\s+)/);
    p.replaceChildren(...words.map((w) => {
      if (!w || /^\s+$/.test(w)) return document.createTextNode(w);
      const el = document.createElement("span");
      el.className = "w";
      el.style.setProperty("--k", String(k++));
      el.textContent = w;
      return el;
    }));
  };
  $$<HTMLElement>(".qa__a p").forEach((p) => {
    // only answers that are plain text (an answer with a link or emphasis is left as it is)
    if (p.children.length === 0) split(p);
  });
  $(".qas")?.classList.add("qas--ink");
  s.signal.addEventListener("abort", () => $(".qas")?.classList.remove("qas--ink"));
}
