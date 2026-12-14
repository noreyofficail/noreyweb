/* "Your names on it", hands on (sections.tsx KeepSection, site.css .engrave / .d3). The drive is drawn in
   3D with CSS faces. While on screen it sways a little and turns with a drag, springing back the short way
   when let go; the names typed in the field are cut into its face a letter at a time, a spark at the
   newest, and the drive turns to show them. The names never leave the browser. Where motion is reduced
   it holds still (a drag still turns it) and the letters simply appear. */
import { $, clamp, prefersReduced, type Scope } from "./scope";

/** the letters as a reader sees them (an emoji or an accented letter is one), where the browser can tell */
const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const chars = (text: string) => (segmenter ? Array.from(segmenter.segment(text), (x) => x.segment) : Array.from(text));

const REST_RY = -24;
const REST_RX = -12;

export function initKeep(s: Scope) {
  initClips(s);
  initGallery(s);
  initDrive(s);
}

/* "The gallery": a tap on a photo of the sliding wall lifts it out, bigger, over the tile (the wall
   stops); a tap anywhere on the tile, Escape, or the tile leaving the screen puts it back. */
function initGallery(s: Scope) {
  const tile = $<HTMLElement>(".tile--gallery");
  const wall = tile ? $<HTMLElement>(".tile__wall", tile) : null;
  if (!tile || !wall) return;
  const reduce = prefersReduced();
  wall.classList.add("tile__wall--hands");
  let lifted: { el: HTMLImageElement; from: () => string } | null = null;
  let lifting: Animation | null = null; // the way out, still running: a drop asked for then waits for it
  let dropAsked = false;
  const flyFrom = (src: DOMRect, el: HTMLElement) => {
    const to = el.getBoundingClientRect();
    return `translate(${(src.left - to.left).toFixed(1)}px, ${(src.top - to.top).toFixed(1)}px) scale(${(src.width / Math.max(1, to.width)).toFixed(4)})`;
  };
  const drop = () => {
    if (!lifted) return;
    if (lifting) {
      dropAsked = true;
      return;
    }
    const { el, from } = lifted;
    lifted = null;
    tile.classList.remove("tile--lifted");
    if (reduce || !el.animate) return el.remove();
    const a = el.animate([{ transform: "none", opacity: 1 }, { transform: from(), opacity: 0.4 }], { duration: 380, easing: "cubic-bezier(.5, 0, .75, .2)", fill: "forwards" });
    a.onfinish = () => el.remove();
  };
  s.on(wall, "click", (e: MouseEvent) => {
    const img = (e.target as Element).closest?.("img");
    if (!(img instanceof HTMLImageElement) || lifted) return;
    // not a photo in the wall's faded top, which can hardly be seen
    const ir = img.getBoundingClientRect();
    const wr0 = wall.getBoundingClientRect();
    if (ir.top + ir.height / 2 < wr0.top + wr0.height * 0.3) return;
    e.stopPropagation();
    const el = document.createElement("img");
    el.className = "lift";
    el.alt = "";
    const tr = tile.getBoundingClientRect();
    const wr = wall.getBoundingClientRect();
    // over the wall, under the tile's words, as big as fits there
    const text = $<HTMLElement>("p", tile)?.getBoundingClientRect().bottom ?? tr.top;
    const room = tr.bottom - 20 - (text + 16);
    const w = Math.max(120, Math.min(tr.width * 0.62, 320, room * 0.75, (wr.height + 60) * 0.75));
    const h = (w * 4) / 3;
    // the same photo in a size for its new width (the wall's copy is a thumbnail)
    if (img.srcset) {
      el.srcset = img.srcset;
      el.sizes = `${Math.round(w)}px`;
    }
    el.src = img.currentSrc || img.src;
    el.style.width = `${w}px`;
    el.style.left = `${(tr.width - w) / 2}px`;
    el.style.top = `${Math.max(text + 16 - tr.top, tr.height - 20 - h)}px`;
    tile.appendChild(el);
    tile.classList.add("tile--lifted");
    // the way back is to wherever that photo has slid to by then
    const from = () => (img.isConnected ? flyFrom(img.getBoundingClientRect(), el) : "scale(.6)");
    lifted = { el, from };
    if (!reduce && el.animate) {
      const a = (lifting = el.animate([{ transform: from(), opacity: 0.6 }, { transform: "none", opacity: 1 }], { duration: 560, easing: "cubic-bezier(.2, .9, .25, 1.08)" }));
      a.onfinish = a.oncancel = () => {
        lifting = null;
        if (dropAsked) {
          dropAsked = false;
          drop();
        }
      };
    }
  });
  s.on(tile, "click", () => drop());
  s.on(document, "keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape") drop();
  });
  s.io(([e]) => {
    if (!e.isIntersecting) drop();
  }).observe(tile);
  // the page's scripts stopping: nothing left lifted (should Next keep this markup while away)
  s.signal.addEventListener("abort", () => {
    tile.querySelectorAll(".lift").forEach((el) => el.remove());
    tile.classList.remove("tile--lifted");
  });
}

/* "Short clips": the phone plays its clips like a reel. Each clip's captions come a sentence at a time,
   then the next clip slides up; a tap goes to the next one at once. Only while it's on screen, and not
   by itself where motion is reduced (a tap still works). */
function initClips(s: Scope) {
  const phone = $<HTMLElement>(".tile--clips .phone");
  const cap = phone ? $<HTMLElement>(".phone__cap", phone) : null;
  if (!phone || !cap) return;
  let clips: string[][] = [];
  try {
    clips = (JSON.parse(phone.dataset.clips || "[]") as string[][]).filter((c) => Array.isArray(c) && c.length);
  } catch {
    clips = [];
  }
  if (!clips.length) return;
  const dots = Array.from(phone.querySelectorAll<HTMLElement>(".phone__dots i"));
  const reduce = prefersReduced();
  let clip = 0;
  let line = 0;
  let timer: number | null = null;
  let swap: number | null = null;
  const say = (text: string) => {
    s.clearTimeout(swap);
    if (reduce) {
      cap.textContent = text;
      return;
    }
    cap.classList.add("swap");
    swap = s.timeout(() => {
      cap.textContent = text;
      cap.classList.remove("swap");
    }, 300);
  };
  const show = (i: number) => {
    clip = ((i % clips.length) + clips.length) % clips.length;
    line = 0;
    phone.style.setProperty("--clip", String(clip));
    dots.forEach((d, k) => d.classList.toggle("on", k === clip));
    say(clips[clip][0]);
  };
  const tick = () => {
    line++;
    if (line < clips[clip].length) say(clips[clip][line]);
    else if (clips.length > 1) show(clip + 1);
    else {
      if (line > 1) say(clips[0][0]); // (a single line stays put rather than blinking)
      line = 0;
    }
  };
  let seen = false;
  const run = () => {
    s.clearInterval(timer);
    timer = seen && !reduce ? s.interval(tick, 2200) : null;
  };
  s.io(([e]) => {
    seen = e.isIntersecting;
    run();
  }, { threshold: 0.35 }).observe(phone);
  if (clips.length > 1) {
    phone.classList.add("phone--reel");
    s.on(phone, "click", () => {
      show(clip + 1);
      run(); // a fresh wait before it moves on by itself
    });
  }
}

/* "Your names on it": the drive. */
function initDrive(s: Scope) {
  const tile = $<HTMLElement>(".tile--drive");
  const box = tile ? $<HTMLElement>(".d3", tile) : null;
  const input = tile ? $<HTMLInputElement>(".engrave__field input", tile) : null;
  const face = box ? $<HTMLElement>(".d3__front", box) : null;
  const names = box ? $<HTMLElement>(".d3__names", box) : null;
  const spark = box ? $<HTMLElement>(".d3__spark", box) : null;
  if (!tile || !box || !input || !face || !names) return;
  const reduce = prefersReduced();
  const sample = (input.placeholder || names.textContent || "").trim();
  let facingUntil = 0; // after a letter is cut, the drive turns its face to the visitor for a moment

  /* ---------- the engraving ---------- */
  let cut: string[] = [];
  const letter = (ch: string, hot: boolean, delay: number) => {
    const el = document.createElement("span");
    el.textContent = ch;
    if (hot) {
      el.className = "hot";
      el.style.animationDelay = `${delay}ms`;
    }
    return el;
  };
  const fit = () => {
    // the names shrink to fit the face (layout sizes: the 3D turn doesn't change them)
    names.style.fontSize = "";
    const room = face.clientWidth - 30;
    const w = names.offsetWidth;
    const base = parseFloat(getComputedStyle(names).fontSize) || 26; // 26 px, 30 on wide screens
    if (w > room && w > 0) names.style.fontSize = `${Math.max(8, base * (room / w)).toFixed(1)}px`;
  };
  const engrave = (typed: boolean) => {
    const want = chars(input.value.replace(/\s+/g, " ").trim() || sample);
    let same = 0;
    while (same < cut.length && same < want.length && cut[same] === want[same]) same++;
    if (same === cut.length && same === want.length) return;
    // letters both have in common stay as they are (their glow isn't started again); the rest are cut new
    const kept = Array.from(names.children).slice(0, same);
    const fresh = want.slice(same).map((ch, i) => letter(ch, typed && !reduce, i * 45));
    names.replaceChildren(...kept, ...fresh);
    cut = want;
    fit();
    if (!typed || reduce) return;
    facingUntil = performance.now() + 1800;
    wake();
    const last = names.lastElementChild as HTMLElement | null;
    if (spark && last && fresh.length) {
      const x = names.offsetLeft + last.offsetLeft + last.offsetWidth;
      spark.style.left = `${x}px`;
      spark.animate?.(
        [{ opacity: 1, transform: "scale(1.5)" }, { opacity: 0, transform: "scale(.3)" }],
        { duration: 520 + (fresh.length - 1) * 45, easing: "ease-out" },
      );
    }
  };
  names.replaceChildren(...chars(sample).map((ch) => letter(ch, false, 0)));
  cut = chars(sample);
  fit();
  // (not while a keyboard is still composing a letter, e.g. Amharic: the finished letter is cut)
  s.on(input, "input", (e: InputEvent) => {
    if (!e.isComposing) engrave(true);
  });
  s.on(input, "compositionend", () => engrave(true));
  document.fonts?.ready.then(() => {
    if (!s.signal.aborted) fit();
  });
  s.on(window, "resize", fit);

  /* ---------- the turn ---------- */
  let ry = REST_RY;
  let rx = REST_RX;
  let drag: { id: number; x: number; y: number; ry: number; rx: number } | null = null;
  let seen = false;
  let raf = 0;
  let last = 0;
  const write = () => {
    box.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    box.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    // the shadow narrows as the drive turns end on
    box.style.setProperty("--sh", (0.35 + 0.6 * Math.abs(Math.cos((ry * Math.PI) / 180))).toFixed(3));
  };
  const step = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    let moving = !!drag;
    if (!drag) {
      const t = now / 1000;
      const facing = now < facingUntil;
      const goalY = facing ? -10 : reduce ? REST_RY : REST_RY + 16 * Math.sin(t * 0.55);
      const goalX = facing ? -6 : reduce ? REST_RX : REST_RX + 4 * Math.sin(t * 0.4 + 1);
      // back to the goal the short way round (a drive spun round twice doesn't unwind twice)
      ry = goalY + ((((ry - goalY + 180) % 360) + 360) % 360) - 180;
      const k = 1 - Math.exp(-dt * (facing ? 5 : 2.6));
      ry += (goalY - ry) * k;
      rx += (goalX - rx) * k;
      moving = !reduce || facing || Math.abs(goalY - ry) > 0.05 || Math.abs(goalX - rx) > 0.05;
    }
    write();
    if (seen && moving) raf = s.raf(step);
    else last = 0;
  };
  function wake() {
    if (!raf && seen) raf = s.raf(step);
  }
  write();

  s.io(([e]) => {
    seen = e.isIntersecting;
    if (seen) wake();
  }).observe(box);

  s.on(box, "pointerdown", (e: PointerEvent) => {
    if (drag || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ry, rx };
    box.setPointerCapture?.(e.pointerId);
    box.classList.add("is-drag");
    wake();
  });
  s.on(box, "pointermove", (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    ry = drag.ry + (e.clientX - drag.x) * 0.55;
    rx = clamp(drag.rx - (e.clientY - drag.y) * 0.3, -40, 28);
    wake();
  });
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    box.classList.remove("is-drag");
    wake();
  };
  s.on(box, "pointerup", up);
  s.on(box, "pointercancel", up);
  s.on(box, "lostpointercapture", up);
}
