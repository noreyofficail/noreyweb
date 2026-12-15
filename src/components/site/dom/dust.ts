/* The closing section (gold): charcoal dust lies scattered across it and, as the section scrolls into
   view, gathers into the two-rings mark where the mark stands; once it has formed, the drawn mark shows
   over it, and the rest of the dust writes NOREY, large, in the section's empty corner (below the words
   on phones). The pointer stirs the dust as it passes, and it settles again. Scroll-linked, so scrolling back
   scatters it. Placed from a fixed seed. Not where motion is reduced (the mark simply shows). */
import { $, clamp, prefersReduced, type Scope } from "./scope";

type Grain = { sx: number; sy: number; tx: number; ty: number; delay: number; ph: number; size: number; ox: number; oy: number };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** the mark at `size` px, for its shape: the logo picture itself (parts.tsx Mark) once it has loaded; until
    then an outline of the same rings and mic, in a 120 × 120 box */
function markShape(size: number, img: HTMLImageElement | null) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (!g) return [];
  if (img?.complete && img.naturalWidth) {
    g.drawImage(img, 0, 0, size, size);
    return inked(g, size);
  }
  g.scale(size / 120, size / 120);
  g.strokeStyle = g.fillStyle = "#000";
  g.lineWidth = 6;
  for (const x of [44, 76]) {
    g.beginPath();
    g.arc(x, 70, 26, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  if (g.roundRect) g.roundRect(50, 12, 20, 42, 10);
  else g.rect(50, 12, 20, 42);
  g.fill();
  g.lineWidth = 3;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(60, 93);
  g.lineTo(60, 106);
  g.moveTo(50, 107);
  g.lineTo(70, 107);
  g.stroke();
  return inked(g, size);
}

/** the points of a `size` px square canvas that are inked */
function inked(g: CanvasRenderingContext2D, size: number) {
  const data = g.getImageData(0, 0, size, size).data;
  const pts: [number, number][] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3] > 120) pts.push([x, y]);
  return pts;
}

/** the word at `px` px in the display face, for its shape: its inked pixels and its size */
function wordShape(word: string, font: string, px: number) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d");
  if (!g) return { pts: [] as [number, number][], w: 0, h: 0 };
  g.font = `900 ${px}px ${font}`;
  const m = g.measureText(word);
  const w = Math.ceil(m.actualBoundingBoxRight + m.actualBoundingBoxLeft) + 2;
  const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 2;
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  g.font = `900 ${px}px ${font}`;
  g.fillStyle = "#000";
  g.fillText(word, m.actualBoundingBoxLeft + 1, m.actualBoundingBoxAscent + 1);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const pts: [number, number][] = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 120) pts.push([x, y]);
  return { pts, w, h };
}

export function finalDust(s: Scope) {
  const sec = $<HTMLElement>(".final");
  const mark = sec ? $<HTMLElement>(".final__mark", sec) : null;
  if (!sec || !mark || prefersReduced()) return;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  if (!g) return;
  canvas.className = "final__dust";
  canvas.setAttribute("aria-hidden", "true");
  sec.prepend(canvas);
  sec.classList.add("final--dust");
  // the logo picture the dust forms: placed again once it has loaded (until then, the outline)
  const markImg = mark.querySelector("img");

  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = Math.min(innerWidth, innerHeight) < 700 ? 700 : 1400;
  const grain = (): Grain => ({ sx: rnd(), sy: rnd(), tx: 0, ty: 0, delay: rnd(), ph: rnd() * Math.PI * 2, size: 1 + rnd() * 1.1, ox: 0, oy: 0 });
  const grains: Grain[] = Array.from({ length: N }, grain);
  // the word's dust: scattered with the rest until the mark has formed
  const word: Grain[] = Array.from({ length: Math.round(N * 2.2) }, () => ({ ...grain(), size: 1.3 + rnd() * 1.2 }));
  let wordOk = false;

  let W = 0;
  let H = 0;
  let dpr = 1;
  const layout = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = sec.clientWidth;
    H = sec.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const sr = sec.getBoundingClientRect();
    const mr = mark.getBoundingClientRect();
    const size = Math.max(16, Math.round(mr.width));
    const pts = markShape(size, markImg);
    if (!pts.length) return;
    grains.forEach((p, i) => {
      const [x, y] = pts[Math.floor(((Math.imul(i + 1, 2654435761) >>> 0) / 4294967296) * pts.length)];
      p.tx = mr.left - sr.left + x + (p.ph / Math.PI - 1) * 0.6;
      p.ty = mr.top - sr.top + y + (p.delay - 0.5) * 1.2;
    });
    placeWord(sr);
    request();
  };

  // NOREY: as large as fits the empty room: right of the words and under the title on wide screens,
  // under the button on phones; set to its bottom right
  const placeWord = (sr: DOMRect) => {
    wordOk = false;
    const title = $<HTMLElement>("h2", sec);
    const words = [$<HTMLElement>("p", sec), $<HTMLElement>(".pill", sec)].filter((e): e is HTMLElement => !!e);
    if (!title || !words.length) return;
    const cs = getComputedStyle(sec);
    const padR = parseFloat(cs.paddingRight) || 20;
    const padL = parseFloat(cs.paddingLeft) || 20;
    // where each stands in the section's layout, not where it is drawn: the reveal (site.css [data-reveal])
    // still has the button shifted down until it shows, and the word's room must not depend on that
    const at = (e: HTMLElement) => {
      if (e.offsetParent === sec) return { r: e.offsetLeft + e.offsetWidth, b: e.offsetTop + e.offsetHeight };
      const q = e.getBoundingClientRect();
      return { r: q.right - sr.left, b: q.bottom - sr.top };
    };
    // the title's tight line-height lets its italic tail hang below its box: clear that too
    const tb = at(title).b + (parseFloat(getComputedStyle(title).fontSize) || 40) * 0.25;
    const wr = Math.max(...words.map((e) => at(e).r));
    const wb = Math.max(...words.map((e) => at(e).b));
    const wide = W >= 700;
    const box = wide
      ? { l: wr + 48, r: W - padR, t: tb + 24, b: H - 44 }
      : { l: padL, r: W - padR, t: wb + 22, b: H - 22 };
    if (box.r - box.l < 120 || box.b - box.t < 36) return;
    const font = getComputedStyle(title).fontFamily || "sans-serif";
    const probe = wordShape("NOREY", font, 100);
    if (!probe.w || !probe.h) return;
    const px = Math.floor(100 * Math.min((box.r - box.l) / probe.w, (box.b - box.t) / probe.h, 4));
    const shape = wordShape("NOREY", font, px);
    if (!shape.pts.length) return;
    const ox = box.r - shape.w;
    const oy = box.b - shape.h;
    word.forEach((p, i) => {
      const [x, y] = shape.pts[Math.floor(((Math.imul(i + 7, 2654435761) >>> 0) / 4294967296) * shape.pts.length)];
      p.tx = ox + x + (p.ph / Math.PI - 1) * 0.6;
      p.ty = oy + y + (p.delay - 0.5) * 1.2;
    });
    wordOk = true;
  };

  // the pointer pushes the dust aside as it passes
  let px = -1e4;
  let py = -1e4;
  s.on(sec, "pointermove", (e: PointerEvent) => {
    const r = sec.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
    request();
  });
  s.on(sec, "pointerleave", () => {
    px = py = -1e4;
  });

  let raf = 0;
  let inView = false;
  let formed = false;
  let mf = 0; // the mark's dust fading to a trace once the drawn mark shows (0 … 1)
  let wp = 0; // the word: 0 scattered … 1 written (it follows the mark, over about two seconds)
  let lastNow = 0;
  const t0 = performance.now();
  const frame = (now: number) => {
    raf = 0;
    const t = (now - t0) / 1000;
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    const r = sec.getBoundingClientRect();
    // from the section's top at 92% of the screen down to 32%: scattered → the mark
    // (on a screen so tall the page ends before that, the bottom of the page counts as there)
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    const gp = atEnd ? 1 : clamp((innerHeight * 0.92 - r.top) / (innerHeight * 0.6));
    const isFormed = gp >= 0.999;
    if (isFormed !== formed) {
      formed = isFormed;
      sec.classList.toggle("final--formed", formed);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // the mark's dust fades to a soft trace once formed (the drawn mark stands over it)
    mf = formed ? Math.min(1, mf + dt / 1.2) : Math.max(0, mf - dt / 0.6);
    g.fillStyle = `rgba(41, 41, 41, ${(0.82 * (1 - 0.6 * mf)).toFixed(3)})`;
    let moving = !formed;
    const wantWord = formed && wordOk ? 1 : 0;
    wp = wantWord > wp ? Math.min(1, wp + dt / 2.2) : Math.max(0, wp - dt / 0.9);
    if (wp !== wantWord || mf !== (formed ? 1 : 0)) moving = true;
    const n = grains.length;
    // (a word that found no room is not drawn at all, rather than left lying about as dust)
    for (let i = 0; i < n + (wordOk ? word.length : 0); i++) {
      const isWord = i >= n;
      if (i === n) g.fillStyle = "rgba(41, 41, 41, .8)";
      const p = isWord ? word[i - n] : grains[i];
      const k = isWord ? ease(clamp((wp - p.delay * 0.45) / 0.55)) : ease(clamp((gp - p.delay * 0.4) / 0.6));
      const drift = (1 - k) * 7;
      let x = p.sx * W + (p.tx - p.sx * W) * k + Math.sin(t * 0.55 + p.ph) * drift;
      let y = p.sy * H + (p.ty - p.sy * H) * k + Math.cos(t * 0.43 + p.ph * 1.3) * drift;
      // pushed by the pointer, springing back
      const dx = x + p.ox - px;
      const dy = y + p.oy - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < 4900) {
        const f = (1 - Math.sqrt(d2) / 70) * 2.2;
        const d = Math.sqrt(d2) || 1;
        p.ox += (dx / d) * f;
        p.oy += (dy / d) * f;
      }
      p.ox *= 0.92;
      p.oy *= 0.92;
      if (Math.abs(p.ox) + Math.abs(p.oy) > 0.05) moving = true;
      x += p.ox;
      y += p.oy;
      g.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
    }
    // keep drawing while it drifts, gathers or is stirred; once formed and still, until the next scroll
    if (inView && moving) request();
  };
  function request() {
    if (!raf && inView) raf = requestAnimationFrame(frame);
  }
  const io = s.io(([e]) => {
    inView = e.isIntersecting;
    if (inView) request();
  });
  io.observe(sec);
  s.on(window, "scroll", request, { passive: true });
  // the section and its mark change size with the fonts and the window: place the dust again
  const ro = new ResizeObserver(layout);
  ro.observe(sec);
  ro.observe(mark);
  if (markImg && !(markImg.complete && markImg.naturalWidth)) s.on(markImg, "load", layout, { once: true });
  // the word is drawn in the title's face, which may arrive after this runs
  document.fonts?.ready.then(() => {
    if (!s.signal.aborted) layout();
  });
  s.signal.addEventListener("abort", () => {
    ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
    canvas.remove();
    sec.classList.remove("final--dust", "final--formed");
  });
}
