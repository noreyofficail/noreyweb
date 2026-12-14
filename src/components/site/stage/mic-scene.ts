/* The opening scene: one microphone, the Norey mic, standing on the page's own ivory.

   Everything is built here in code, no model files: a woven grille you can see through to the gold
   capsule inside, a gold band engraved with the name, a brushed charcoal body with machined grooves,
   a yoke with knurled gold knobs, a stand on a weighted base, and the cable. It is lit by a studio
   that is also made in code (softboxes, a warm gold card, dark flags), so charcoal reads charcoal with
   crisp edges and the gold catches long highlights.

   The canvas is transparent: the ivory behind it is the page's own (.hero__stage in site.css), so the
   scene meets the page exactly. Scrolling the page moves the camera from shot to shot (KEYS); while
   someone is talking (the captions) the mic's light and the glow behind it follow a voice. At the end
   the mic fades into the page. Loaded only after the page has finished loading (see home.ts). */
import * as THREE from "three";
import { thruAt } from "./ring-timing";

export type Stage = {
  /** 0 = the opening wide shot, 1 = the end of the pinned scroll */
  setProgress(p: number): void;
  stop(): void;
  /** off the page, everything kept loaded, so coming back to it is instant (see engine.ts) */
  park(): void;
  /** back onto the page, inside this host */
  attach(host: HTMLElement): void;
  /** settles once the scene has drawn its first frame */
  ready: Promise<void>;
  /** scene "set": how many cameras stand round the mic, and whether the gimbal runs on its rail */
  choose?(cameras: number, gimbal: boolean): void;
};

/** how much a device can draw (engine.ts picks it; devices that can't draw it get a still picture) */
export type Tier = "high" | "mid" | "low";
type Quality = { dpr: number; aa: boolean; shadow: number; physical: boolean; segs: number };
const QUALITY: Record<Tier, Quality> = {
  // big screens: sharp, soft shadows, clear coat and brushed metal
  high: { dpr: 2, aa: true, shadow: 2048, physical: true, segs: 128 },
  // phones and tablets
  mid: { dpr: 1.75, aa: true, shadow: 1024, physical: true, segs: 96 },
  // weak GPUs, small memory: one pixel per pixel, no shadow map (the soft blob stays), plain materials
  low: { dpr: 1, aa: false, shadow: 0, physical: false, segs: 64 },
};
/** what the page hears from the stage while it loads and runs; the functions may be swapped later (engine.ts) */
export type StageHooks = {
  /** 0..1, only ever rising */
  progress?(f: number): void;
  /** frames still run long after every step down: the page should show the still picture instead */
  slow?(): void;
};
export type StageOptions = {
  still: boolean;
  tier: Tier;
  hooks: StageHooks;
  /** keep the tier: no stepping down (?stage= in the address) */
  fixed?: boolean;
  /** "hero": the mic on its stand, the camera tour, the ring (the default). "apart": the same mic alone on
      charcoal, coming apart along its axis as the page scrolls, a gold ring scanning up it, each part's
      place on the screen written for the page's labels (APART, home.ts). "set": the mic on its stand with a
      package's cameras on tripods round it (choose), seen from above at three quarters (packs.ts) */
  scene?: "hero" | "apart" | "set";
};

/** a moment for the page between the pieces of the build, so no one piece holds it up for long */
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

type V3 = [number, number, number];
type P2 = [number, number]; // a lathe profile point: [radius, height]

/* ---------- camera path: one key per shot, reached at `at`, held for `hold` ----------
   The `at`s match the captions' windows in home.ts (SHOT_WIN) and the still pictures (stills.ts).
   On tall (phone) screens: `fit` is how far the view widens to keep the shot's width (1 for the wide
   shots, little for close-ups), and `ty` moves the picture up (+) or down (-) by that share of the
   screen. On wide screens `tx` moves the picture right by that share of the width (away from the words)
   and `wy` moves it up (+), clear of the words along the bottom. */
type Key = { pos: V3; look: V3; fov: number; at: number; hold: number; fit: number; ty: number; tx: number; wy: number };
/** the gold band the camera flies through: a sculpture of a wedding ring (7 cm across, like the giant
    name, larger than life), standing on its edge on the floor in front of the base. After the low shot it
    spins like a coin and settles with its opening to the camera (pose), which then goes through it. */
const RING_IN = 0.03;
const RING_OUT = 0.036;
const RING_HALF = 0.006; // half its width
const RING: V3 = [0.2, RING_OUT, 0.24];
const RING_AXIS: V3 = [0.6, 0, 0.8]; // which way its opening faces (a unit vector, level)
const alongRing = (d: number, up = 0): V3 => [RING[0] + RING_AXIS[0] * d, RING[1] + up, RING[2] + RING_AXIS[2] * d];
const KEYS: Key[] = [
  { pos: [0.72, 0.64, 2.2], look: [0, 0.38, 0], fov: 30, at: 0, hold: 0.07, fit: 1.3, ty: 0.27, tx: 0, wy: 0.105 }, // the whole mic, in front of its giant name
  { pos: [-0.31, 0.71, 0.37], look: [0, 0.645, 0.02], fov: 24, at: 0.24, hold: 0.09, fit: 0.25, ty: 0.2, tx: 0.12, wy: 0 }, // her mize: into the grille from the left
  { pos: [0.04, 0.57, 0.64], look: [0, 0.6, 0.01], fov: 28, at: 0.43, hold: 0, fit: 0.6, ty: 0.08, tx: 0, wy: 0 }, // swinging round the front
  { pos: [0.34, 0.565, 0.25], look: [0, 0.585, 0.0], fov: 24, at: 0.55, hold: 0.09, fit: 0.25, ty: 0.2, tx: -0.12, wy: 0 }, // his mize: the gold band from the right
  { pos: [0.86, 0.1, 1.06], look: [0, 0.41, 0], fov: 30, at: 0.76, hold: 0.03, fit: 0.7, ty: 0.05, tx: 0.12, wy: 0 }, // low, the whole mic
  { pos: alongRing(0.3, 0.03), look: alongRing(0, 0.004), fov: 30, at: 0.865, hold: 0.04, fit: 0.35, ty: 0, tx: 0, wy: 0 }, // down to the ring as it stops spinning, and a long look
  { pos: alongRing(-0.06), look: alongRing(-1), fov: 30, at: 0.94, hold: 0.06, fit: 0, ty: 0, tx: 0, wy: 0 }, // then through it (the page shows the wedding in it: home.ts)
];

/** how far the ring still has to turn at a point of the scroll: a turn and a half, slowing to a stop */
const RING_SPIN = (p: number) => {
  const x = Math.min(1, Math.max(0, (p - 0.79) / 0.075));
  return Math.PI * 3 * Math.pow(1 - x, 2.4);
};

/* ---------- the mic coming apart (scene "apart") ----------
   Each part moves along the mic's axis by `open` metres when fully apart. The labels on the page point at
   `y` (on the axis, in the part's own space), `r` out to the side the label is on (-1 left, 1 right). The
   order is the page's labels' order (data-i in sections.tsx): the grille, the capsule, its shock mount,
   the engraved band, the plug. */
type Part = "head" | "capsule" | "band" | "body" | "plug";
const OPEN: Record<Part, number> = { plug: -0.07, body: 0, band: 0.055, capsule: 0.12, head: 0.24 };
const APART: { part: Part; y: number; r: number; side: -1 | 1 }[] = [
  { part: "head", y: 0.16, r: 0.056, side: 1 },
  { part: "capsule", y: 0, r: 0.031, side: 1 },
  { part: "capsule", y: -0.045, r: 0.032, side: -1 }, // the shock mount's rods, under the capsule
  { part: "band", y: 0.0575, r: 0.054, side: -1 },
  { part: "plug", y: -0.017, r: 0.011, side: -1 },
];
/** the mic's ends, apart and together (its axis), to keep it centred as it opens */
const SPAN_SHUT: [number, number] = [-0.181, 0.241];
const SPAN_OPEN: [number, number] = [SPAN_SHUT[0] + OPEN.plug, SPAN_SHUT[1] + OPEN.head];
/** over the pin: the parts separate, the scan rises up the mic and each label draws as it passes */
const apartAt = (p: number) => ({ open: smooth(clamp01((p - 0.08) / 0.42)), scan: clamp01((p - 0.14) / 0.5) });

/** who is talking at a point of the scroll (the captions): -1 = nobody */
const speakerAt = (p: number) => (p > 0.14 && p < 0.42 ? 0 : p >= 0.46 && p < 0.7 ? 1 : -1);

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ---------- the palette (site.css): charcoal, warm gold, ivory ---------- */
const CHARCOAL = 0x2a2927;
const GOLD = 0xe0b770; // the metal: a touch lighter than --gold, metal reads darker than paint
const CHAMPAGNE = 0xebe3d1; // the grille: an ivory metal, like the logo's mic head
/** the mic's pivot (the yoke's knobs), its tilt toward the speaker, and how high the stand holds it */
const PIVOT_Y = 0.52;
const TILT = 0.16;

export async function mountStage(host: HTMLElement, opts: StageOptions): Promise<Stage> {
  // the parts floating apart cast no shadow worth a shadow map (there is no floor)
  const q = opts.scene === "apart" ? { ...QUALITY[opts.tier], shadow: 0 } : QUALITY[opts.tier];
  const canvas = document.createElement("canvas");
  canvas.className = opts.scene === "apart" ? "apart__canvas" : opts.scene === "set" ? "pset__canvas" : "hero__canvas";
  // transparent: the page's ivory shows behind the mic
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, alpha: true, powerPreference: "high-performance" });
  try {
    return await build(host, opts, q, canvas, renderer);
  } catch (e) {
    // a build that fails part way (low memory, say) must not leave a canvas or a GL context behind
    canvas.remove();
    renderer.dispose();
    renderer.forceContextLoss();
    throw e;
  }
}

/* ---------- textures drawn in code ---------- */
const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
};

/** A woven wire mesh: shading (for the colour and the bumps) and coverage (where there is wire). Each
    wire goes over one crossing and under the next, so the light catches a real weave. */
function wovenMesh() {
  const N = 8; // cells per tile
  const S = 256;
  const cell = S / N;
  const wire = cell * 0.46;
  const [shade, g] = canvasOf(S, S);
  const [cover, a] = canvasOf(S, S);
  g.fillStyle = "#000";
  g.fillRect(0, 0, S, S);
  a.fillStyle = "#000";
  a.fillRect(0, 0, S, S);
  const bar = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, across: boolean, lit: boolean) => {
    if (!lit) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, w, h);
      return;
    }
    // a round wire: bright along its middle, dark at its edges
    const gr = across ? ctx.createLinearGradient(x, y, x, y + h) : ctx.createLinearGradient(x, y, x + w, y);
    gr.addColorStop(0, "#3a3a3a");
    gr.addColorStop(0.45, "#f2f2f2");
    gr.addColorStop(0.6, "#d8d8d8");
    gr.addColorStop(1, "#2c2c2c");
    ctx.fillStyle = gr;
    ctx.fillRect(x, y, w, h);
  };
  for (const ctx of [g, a]) {
    const lit = ctx === g;
    // the wires one way, then the other; at each crossing whichever is "over" is drawn last
    for (let i = 0; i < N; i++) bar(ctx, 0, i * cell + (cell - wire) / 2, S, wire, true, lit);
    for (let i = 0; i < N; i++) bar(ctx, i * cell + (cell - wire) / 2, 0, wire, S, false, lit);
    if (lit) {
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          if ((i + j) % 2) continue; // here the across wire is on top
          const y = i * cell + (cell - wire) / 2;
          const x = j * cell + (cell - wire) / 2;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x - 1, y, wire + 2, wire);
          ctx.clip();
          bar(ctx, 0, y, S, wire, true, true);
          ctx.restore();
          // the under wire dips into shadow beside the crossing
          ctx.fillStyle = "rgba(0,0,0,.35)";
          ctx.fillRect(x - 2, y, 2, wire);
          ctx.fillRect(x + wire, y, 2, wire);
        }
    }
  }
  return { shade, cover };
}

/** Fine vertical streaks for brushed metal (as a roughness map: brighter = rougher). */
function brushed(base: number, spread: number) {
  const [c, g] = canvasOf(512, 4);
  for (let x = 0; x < 512; x++) {
    // a few frequencies of streak, deterministic (no Math.random: the same metal every visit)
    const v = base + spread * (0.5 * Math.sin(x * 0.91) + 0.3 * Math.sin(x * 2.37 + 1.3) + 0.2 * Math.sin(x * 5.71 + 0.4));
    const k = Math.round(clamp01(v) * 255);
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.fillRect(x, 0, 1, 4);
  }
  return c;
}

/** The gold band's engraving: "NOREY" four times round (a screw between each), with a hairline above
    and below. Drawn twice: as a colour map (white, the letters darker) and a bump map (the letters cut in). */
function engraving(font: string, ground: string, cut: string) {
  const W = 2048;
  const H = 192;
  const [c, g] = canvasOf(W, H);
  g.fillStyle = ground;
  g.fillRect(0, 0, W, H);
  g.fillStyle = cut;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${H * 0.27}px ${font}`;
  const say = "N O R E Y";
  // the band's straight part is the middle third of the texture (see bandProfile)
  for (const x of [0, W / 4, W / 2, (3 * W) / 4, W]) g.fillText(say, x, H / 2 + 2);
  // hairlines above and below the letters, machined round the band
  g.fillRect(0, H * 0.36, W, 2);
  g.fillRect(0, H * 0.64 - 2, W, 2);
  return c;
}

/** the name in the headline's face, gold, cropped tight to the letters: the giant word behind the mic */
function nameplate(font: string) {
  const size = 640;
  const pad = 16;
  const [, probe] = canvasOf(8, 8);
  probe.font = `900 ${size}px ${font}`;
  const m = probe.measureText("NOREY");
  const W = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2;
  const H = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
  const [c, g] = canvasOf(W, H);
  g.font = probe.font;
  const gr = g.createLinearGradient(0, pad, 0, H - pad);
  gr.addColorStop(0, "#d4b274");
  gr.addColorStop(1, "#c6a15b");
  g.fillStyle = gr;
  g.fillText("NOREY", pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
  return { canvas: c, aspect: W / H, pad: pad / H };
}

/** the words engraved inside the ring, round its inner face (the lathe's v from about .62 to .88; the
    letters drawn wider than they will look, as the circle is longer than the face is tall) */
function ringWords(font: string, ground: string, cut: string) {
  const W = 2048;
  const H = 256;
  const [c, g] = canvasOf(W, H);
  g.fillStyle = ground;
  g.fillRect(0, 0, W, H);
  g.fillStyle = cut;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `italic 400 ${H * 0.17}px ${font}`;
  g.save();
  g.translate(0, H * 0.25);
  g.scale(1.5, 1);
  for (let k = 0; k < 2; k++) g.fillText("Norey  \u00B7  in their words  \u00B7", ((k + 0.5) * W) / 2 / 1.5, 0);
  g.restore();
  return c;
}

/** a band that is dark along its top edge and fades away down it: the shadow at the foot of the name */
function footShadow() {
  const [c, g] = canvasOf(8, 128);
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "rgba(42,41,39,.2)");
  gr.addColorStop(1, "rgba(42,41,39,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 8, 128);
  return c;
}

/** a soft round spot: the glow behind the mic, the shadow under its base */
function spot(inner: string, outer: string) {
  const [c, g] = canvasOf(256, 256);
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  return c;
}

/** A profile resampled at even steps along its length, so a texture's v runs evenly down the lathe. */
function evenly(pts: P2[], n: number): THREE.Vector2[] {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1];
  const out: THREE.Vector2[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = (total * i) / (n - 1);
    while (j < pts.length - 1 && len[j] < d) j++;
    const t = (d - len[j - 1]) / Math.max(1e-9, len[j] - len[j - 1]);
    out.push(new THREE.Vector2(lerp(pts[j - 1][0], pts[j][0], t), lerp(pts[j - 1][1], pts[j][1], t)));
  }
  return out;
}
const arcLength = (pts: P2[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

/* ---------- the mic's shapes (metres; the mic's own space, its axis up y, its front +z) ---------- */
const R = 0.052; // the grille's radius
const GRILLE_FROM = 0.07; // where the grille starts (the band's top)
const GRILLE_DOME = 0.19; // where its sides turn into the dome
const CROWN = 0.012; // the solid cap at the very top, where the weave would pinch
/** the grille's outline: straight sides, then a dome up to the crown */
const headProfile = (r: number): P2[] => {
  const pts: P2[] = [[r, GRILLE_FROM], [r, GRILLE_DOME]];
  const end = Math.acos(CROWN / R);
  for (let i = 1; i <= 24; i++) {
    const a = (end * i) / 24;
    pts.push([r * Math.cos(a), GRILLE_DOME + r * Math.sin(a)]);
  }
  return pts;
};
/** the gold band between body and grille: chamfered, its straight part the middle third */
const bandProfile: P2[] = [[0.0505, 0.045], [0.0536, 0.0478], [0.0536, 0.0672], [0.0505, 0.07]];
/** the body: an XLR socket underneath, a collar, two machined grooves, tapering up into the band */
const bodyProfile: P2[] = [
  [0, -0.1215], [0.0112, -0.1215], [0.0122, -0.127], [0.034, -0.127], [0.0392, -0.1252], [0.0408, -0.1215], [0.0408, -0.112],
  [0.0399, -0.1108], [0.0399, -0.1072], [0.0412, -0.106], // a groove above the collar
  [0.0426, -0.068], [0.0429, -0.0628], [0.0419, -0.0616], [0.0419, -0.0596], [0.0431, -0.0584], // another, a third of the way up
  [0.0452, 0.0], [0.0461, 0.03], [0.0468, 0.0415], [0.0478, 0.0442], [0.0505, 0.045],
];
/** the stand's weighted base: a chamfered disc with a groove for a gold inlay and a boss for the tube */
const baseProfile: P2[] = ([
  [0, 0.0245], [0.0172, 0.0245], [0.0192, 0.0226], [0.0212, 0.0192], [0.098, 0.0172], [0.1038, 0.0166], [0.1044, 0.0152],
  [0.1092, 0.0152], [0.1098, 0.0164], [0.1152, 0.016], [0.1196, 0.0132], [0.1214, 0.0092], [0.1214, 0.0044], [0.1192, 0.0022], [0, 0.0022],
] as P2[]).reverse(); // a lathe's faces look outward when its profile runs from the bottom up

async function build(host: HTMLElement, opts: StageOptions, q: Quality, canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer): Promise<Stage> {
  const { still, hooks } = opts;
  const apart = opts.scene === "apart";
  const set = opts.scene === "set";
  const hero = !apart && !set;
  /* Loading progress for the page: the build, the shaders, the first frame (nothing is downloaded). */
  const part = { build: 0, warm: 0, frame: 0 };
  let told = 0;
  const report = () => {
    const f = part.build * 0.45 + part.warm * 0.5 + part.frame * 0.05;
    if (f > told + 0.004 || (f >= 1 && told < 1)) {
      told = f;
      hooks.progress?.(Math.min(1, f));
    }
  };
  const BUILD_STEPS = 10;
  let builtSteps = 0;
  /** one piece of the build done: report it and let the page breathe */
  const step = () => {
    part.build = Math.min(1, ++builtSteps / BUILD_STEPS);
    report();
    return tick();
  };

  let dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = q.shadow > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap; // (three.js 0.187 has no PCFSoft any more; this is soft)
  renderer.shadowMap.autoUpdate = false; // redrawn every other frame (draw), less once the device struggles
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
  const textures: THREE.Texture[] = [];
  const keep = <T extends THREE.Texture>(t: T) => {
    textures.push(t);
    return t;
  };

  /* ---------- the studio, made in code: what the metal reflects ----------
     A dim warm room with a big softbox overhead, two tall strips at the sides, a warm gold card to
     one side and dark flags low down, so edges read crisp and the gold has something warm to catch. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = (() => {
    const room = new THREE.Scene();
    const glow = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });
    const box = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.3, 0.27), side: THREE.BackSide }));
    room.add(box);
    const panel = (w: number, h: number, m: THREE.Material, pos: V3, look: V3) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.set(...pos);
      p.lookAt(...look);
      room.add(p);
    };
    panel(4.5, 3, glow(7, 6.7, 6.2), [0, 2.9, 0.4], [0, 0, 0]); // the softbox overhead
    panel(0.9, 4, glow(5.5, 5.3, 5), [-4.2, 1.2, 1.2], [0, 1, 0]); // a strip on the left
    panel(0.7, 3.6, glow(4.2, 4.1, 3.9), [3.4, 1.0, -2.6], [0, 1, 0]); // a strip behind, right: the rim
    panel(2.2, 2.6, glow(4.6, 3.2, 1.5), [4.2, 0.9, 1.4], [0, 0.6, 0]); // the warm gold card
    panel(3, 1.6, glow(1.7, 1.62, 1.5), [0, 0.8, 4.4], [0, 0.6, 0]); // soft fill from the front
    panel(4, 1.4, glow(0, 0, 0), [-3.6, 0.2, -1.5], [0, 0.4, 0]); // dark flags: crisp edges
    panel(4, 1.4, glow(0, 0, 0), [1.5, 0.2, -4.4], [0, 0.4, 0]);
    const t = pmrem.fromScene(room, 0.02).texture;
    room.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    return t;
  })();
  scene.environment = envTex;
  scene.environmentIntensity = 0.95;
  await step();

  /* ---------- lights: a soft key from front left (it casts the shadow), a warm rim from behind ---------- */
  const key = new THREE.DirectionalLight(0xfff1e0, 2.1);
  key.position.set(-1.3, 2.5, 1.7);
  key.target.position.set(0, 0.3, 0);
  scene.add(key, key.target);
  if (q.shadow) {
    key.castShadow = true;
    key.shadow.mapSize.set(q.shadow, q.shadow);
    const sc = key.shadow.camera;
    sc.left = -0.75;
    sc.right = 0.75;
    sc.top = 0.9;
    sc.bottom = -0.75;
    sc.near = 1;
    sc.far = 5.5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.012;
  }
  const rim = new THREE.DirectionalLight(0xffd59a, 2.4);
  rim.position.set(1.6, 1.4, -1.8);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0x8a7a62, 0.35));

  /* ---------- materials ---------- */
  const phys = q.physical;
  type MatOpts = THREE.MeshPhysicalMaterialParameters;
  /** physical on the tiers that can afford it; plain standard (no clear coat, no anisotropy) on low */
  const mat = (o: MatOpts) => {
    if (phys) return new THREE.MeshPhysicalMaterial(o);
    const plain: Record<string, unknown> = { ...o };
    for (const k of ["clearcoat", "clearcoatRoughness", "anisotropy", "anisotropyRotation", "sheen", "sheenColor", "sheenRoughness"]) delete plain[k];
    return new THREE.MeshStandardMaterial(plain as THREE.MeshStandardMaterialParameters);
  };
  const streaks = keep(new THREE.CanvasTexture(brushed(0.42, 0.22)));
  streaks.wrapS = streaks.wrapT = THREE.RepeatWrapping;
  streaks.repeat.set(3, 1);
  const goldStreaks = keep(new THREE.CanvasTexture(brushed(0.3, 0.2)));
  goldStreaks.wrapS = goldStreaks.wrapT = THREE.RepeatWrapping;
  goldStreaks.repeat.set(2, 1);
  const M = {
    // satin charcoal paint over brushed metal, with a clear coat
    body: mat({ color: CHARCOAL, metalness: 0.55, roughness: 0.46, roughnessMap: streaks, clearcoat: 0.55, clearcoatRoughness: 0.22, anisotropy: 0.55, anisotropyRotation: Math.PI / 2 }),
    // the yoke and the stand: the same paint, a little rougher
    frame: mat({ color: CHARCOAL, metalness: 0.5, roughness: 0.5, roughnessMap: streaks, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    gold: mat({ color: GOLD, metalness: 1, roughness: 0.24, roughnessMap: goldStreaks, anisotropy: 0.6 }),
    goldPolish: mat({ color: GOLD, metalness: 1, roughness: 0.14 }),
    champagne: mat({ color: CHAMPAGNE, metalness: 1, roughness: 0.3 }),
    rubber: mat({ color: 0x161514, metalness: 0, roughness: 0.82 }),
    // the capsule's diaphragm: gold-sputtered film, faintly lit while someone talks (see pose)
    film: mat({ color: 0xf0c983, metalness: 1, roughness: 0.18, emissive: new THREE.Color(0xd9a54a), emissiveIntensity: 0 }),
    screw: mat({ color: 0x8f8a82, metalness: 1, roughness: 0.3 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.28, 0.1), toneMapped: false }),
  };
  await step();

  /* ---------- building blocks ---------- */
  const add = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const o = add(new THREE.Mesh(geo, m), parent, x, y, z);
    o.castShadow = q.shadow > 0;
    o.receiveShadow = q.shadow > 0;
    return o;
  };
  const lathe = (pts: P2[] | THREE.Vector2[], m: THREE.Material, parent: THREE.Object3D, segs = q.segs) =>
    mesh(new THREE.LatheGeometry(pts.map((p) => (p instanceof THREE.Vector2 ? p : new THREE.Vector2(p[0], p[1]))), segs), m, parent);
  /** a knurled knob or collar along y: ridges cut round it, like the real thing */
  const knurled = (r: number, h: number, m: THREE.Material, parent: THREE.Object3D, ridges = 48) => {
    const geo = new THREE.CylinderGeometry(r, r, h, ridges * 2, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const rr = Math.hypot(x, z);
      if (rr < r * 0.99) continue; // the caps' centres
      const a = Math.atan2(z, x);
      const k = Math.round((a / (Math.PI * 2)) * ridges * 2);
      const f = k % 2 ? 0.93 : 1; // every other edge cut in
      pos.setX(i, x * f);
      pos.setZ(i, z * f);
    }
    geo.computeVertexNormals();
    const o = mesh(geo, m, parent);
    // chamfered rims, polished
    for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(r * 0.985, r * 0.05, 8, 64), M.goldPolish, o, 0, (s * h) / 2, 0).rotation.x = Math.PI / 2;
    return o;
  };

  /* ---------- the mic ---------- */
  const stand = new THREE.Group(); // turns gently on the floor (see pose)
  scene.add(stand);
  const yokeSpace = add(new THREE.Group(), stand, 0, PIVOT_Y, 0); // the yoke's knobs at the origin
  const mic = add(new THREE.Group(), yokeSpace);
  mic.rotation.x = TILT; // leaning toward whoever is talking
  // its parts, each in a group of its own so they can come apart along the axis (scene "apart"; the
  // capsule's group is made with it, below)
  const body = add(new THREE.Group(), mic);
  const band = add(new THREE.Group(), mic);
  const head = add(new THREE.Group(), mic);
  const plug = add(new THREE.Group(), mic, 0, -0.127, 0);

  // the body: brushed charcoal, its two grooves, the XLR socket underneath
  lathe(bodyProfile, M.body, body);
  // the socket's three gold pins, deep in the hole
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.006, 10), M.goldPolish, body, Math.cos(a) * 0.006, -0.124, Math.sin(a) * 0.006);
  }
  // the light on the front: on air
  const ledAt = new THREE.Vector3(0, 0.012, 0.0459);
  const led = mesh(new THREE.SphereGeometry(0.0024, 16, 10), M.led, body, ledAt.x, ledAt.y, ledAt.z);
  led.scale.z = 0.5;
  led.castShadow = false;
  mesh(new THREE.TorusGeometry(0.0032, 0.0007, 8, 24), M.goldPolish, body, ledAt.x, ledAt.y, ledAt.z - 0.0002);
  await step();

  // the gold band, engraved; four screws between the names
  const font = (() => {
    const h1 = document.querySelector(".hero__title, .sec-title"); // (pages without the hero: the "apart" scene)
    return (h1 && getComputedStyle(h1).fontFamily) || "sans-serif";
  })();
  const voiceFont = (() => {
    const tag = document.querySelector(".hero__tag, .ac");
    return (tag && getComputedStyle(tag).fontFamily) || "serif";
  })();
  // the band and the giant name are drawn in the headline's face: make sure it has loaded (not forever)
  await Promise.race([
    Promise.all([document.fonts.load(`900 64px ${font}`), document.fonts.load(`italic 400 32px ${voiceFont}`)]).catch(() => []),
    new Promise((ok) => setTimeout(ok, 1500)),
  ]);
  const bandMap = keep(new THREE.CanvasTexture(engraving(font, "#ffffff", "#6e5835")));
  bandMap.colorSpace = THREE.SRGBColorSpace;
  bandMap.anisotropy = 8;
  const bandBump = keep(new THREE.CanvasTexture(engraving(font, "#808080", "#000000")));
  bandBump.anisotropy = 8;
  const bandMat = mat({
    color: GOLD,
    metalness: 1,
    roughness: 0.2,
    map: bandMap, // the letters a shade darker
    bumpMap: bandBump, // and cut in
    bumpScale: 1.6,
    anisotropy: 0.5,
  });
  lathe(bandProfile, bandMat, band);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4; // between the names (the names are at 0, 90, 180, 270)
    const s = add(new THREE.Group(), band, Math.sin(a) * 0.0537, 0.0575, Math.cos(a) * 0.0537);
    s.rotation.y = a; // its z axis facing out
    const screwHead = mesh(new THREE.CylinderGeometry(0.0021, 0.0023, 0.001, 20), M.screw, s, 0, 0, 0);
    screwHead.rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.0032, 0.00045, 0.0007), M.rubber, s, 0, 0, 0.0005).rotation.z = 0.6; // the slot
  }
  await step();

  // the head: the gold capsule facing front, a dark inner mesh round it, then the woven grille over it all
  const capsule = add(new THREE.Group(), mic, 0, 0.128, 0.0);
  {
    // a 1-inch capsule on its edge, facing the front: a charcoal ring, the gold film, four tiny screws
    mesh(new THREE.TorusGeometry(0.0272, 0.0034, 16, 64), M.frame, capsule);
    const film = mesh(new THREE.CircleGeometry(0.0258, 64), M.film, capsule, 0, 0, 0.0004);
    film.castShadow = false;
    mesh(new THREE.CircleGeometry(0.0258, 64), M.film, capsule, 0, 0, -0.0004).rotation.y = Math.PI; // its back
    mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 24), M.goldPolish, capsule, 0, 0, 0.0012).rotation.x = Math.PI / 2; // the centre terminal
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      mesh(new THREE.SphereGeometry(0.0011, 10, 6), M.screw, capsule, Math.cos(a) * 0.0272, Math.sin(a) * 0.0272, 0.0034);
    }
    // the shock mount it hangs in: a thin gold yoke from the band
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.056, 8), M.gold, capsule, s * 0.031, -0.03, 0);
    mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.062, 8), M.gold, capsule, 0, -0.059, 0).rotation.z = Math.PI / 2;
  }
  // the grille: an ivory metal weave, seen through (two layers drawn back to front)
  const weave = wovenMesh();
  const weaveShade = keep(new THREE.CanvasTexture(weave.shade));
  const weaveCover = keep(new THREE.CanvasTexture(weave.cover));
  const headPts = headProfile(R);
  const around = Math.round((2 * Math.PI * R) / 0.0016 / 8); // a 1.6 mm cell, 8 cells a tile
  const along = Math.max(1, Math.round(arcLength(headPts) / 0.0016 / 8));
  for (const t of [weaveShade, weaveCover]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(around, along);
    t.anisotropy = 8;
  }
  weaveShade.colorSpace = THREE.SRGBColorSpace;
  const grilleMat = (side: THREE.Side) =>
    mat({ color: CHAMPAGNE, metalness: 1, roughness: 0.34, map: weaveShade, bumpMap: weaveShade, bumpScale: 0.6, alphaMap: weaveCover, transparent: true, depthWrite: false, side });
  // the inner mesh: dark and coarser, the same weave
  const innerCover = keep(weaveCover.clone());
  innerCover.repeat.set(Math.round(around * 0.55), Math.max(1, Math.round(along * 0.55)));
  innerCover.needsUpdate = true;
  const innerMat = (side: THREE.Side) => mat({ color: 0x151413, metalness: 0.4, roughness: 0.7, alphaMap: innerCover, transparent: true, opacity: 0.92, depthWrite: false, side });
  const evenHead = evenly(headPts, 64);
  const evenInner = evenly(headProfile(R - 0.0055), 48);
  // drawn back to front: inner back, inner front, outer back, outer front
  const layers = [
    lathe(evenInner, innerMat(THREE.BackSide), head, Math.max(48, q.segs / 2)),
    lathe(evenInner, innerMat(THREE.FrontSide), head, Math.max(48, q.segs / 2)),
    lathe(evenHead, grilleMat(THREE.BackSide), head),
    lathe(evenHead, grilleMat(THREE.FrontSide), head),
  ];
  layers.forEach((l, i) => {
    l.renderOrder = i + 1;
    l.castShadow = i === 1; // one layer throws the head's shadow (shadows ignore the see-through)
  });
  // the frame of the grille: rings round it (the lines on the logo's mic) and two ribs over the top
  for (const y of [GRILLE_FROM + 0.002, 0.1, 0.13, 0.16, GRILLE_DOME]) mesh(new THREE.TorusGeometry(R + 0.0004, 0.00085, 8, q.segs), M.champagne, head, 0, y, 0).rotation.x = Math.PI / 2;
  for (const a of [Math.PI / 2, -Math.PI / 2]) {
    const curve = new THREE.CatmullRomCurve3(headPts.map(([r, y]) => new THREE.Vector3(Math.sin(a) * (r + 0.0005), y, Math.cos(a) * (r + 0.0005))));
    mesh(new THREE.TubeGeometry(curve, 48, 0.0011, 8), M.champagne, head);
  }
  // the crown at the top: a solid gold cap
  const top = GRILLE_DOME + Math.sqrt(R * R - CROWN * CROWN);
  lathe([[CROWN + 0.0012, top - 0.0014], [CROWN + 0.0009, top + 0.0004], [CROWN * 0.7, top + 0.0013], [0, top + 0.0017]], M.goldPolish, head, 48);
  await step();

  /* ---------- the yoke: a charcoal U round the body, knurled gold knobs at its pivots ---------- */
  const yokeX = 0.0528;
  const yokeCurve = new THREE.CatmullRomCurve3(
    ([
      [-yokeX, 0, 0], [-yokeX, -0.08, 0], [-yokeX, -0.14, 0], [-0.044, -0.188, 0], [-0.022, -0.205, 0], [0, -0.209, 0],
      [0.022, -0.205, 0], [0.044, -0.188, 0], [yokeX, -0.14, 0], [yokeX, -0.08, 0], [yokeX, 0, 0],
    ] as V3[]).map((p) => new THREE.Vector3(...p)),
    false,
    "centripetal",
  );
  mesh(new THREE.TubeGeometry(yokeCurve, 160, 0.0044, 14), M.frame, yokeSpace);
  for (const s of [-1, 1]) {
    const pivot = add(new THREE.Group(), yokeSpace, s * yokeX, 0, 0);
    pivot.rotation.z = -Math.PI / 2; // its y axis along +x: out of the body on the right, into it on the left
    mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.0034, 32), M.goldPolish, pivot, 0, -s * 0.0057, 0); // the washer against the body
    mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.0104, 32), M.frame, pivot, 0, 0, 0); // the yoke's eye
    const knob = knurled(0.0118, 0.0105, M.gold, pivot);
    knob.position.y = s * 0.0118;
    mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0012, 32), M.goldPolish, pivot, 0, s * 0.0176, 0); // its polished face
  }
  // the swivel under the yoke, its clutch knob to one side
  const swivel = mesh(new THREE.CylinderGeometry(0.0108, 0.0108, 0.024, 32), M.frame, yokeSpace, 0, -0.214, 0);
  swivel.rotation.z = Math.PI / 2;
  const clutch = add(new THREE.Group(), yokeSpace, 0.019, -0.214, 0);
  clutch.rotation.z = -Math.PI / 2;
  knurled(0.0098, 0.009, M.gold, clutch, 36);
  await step();

  /* ---------- the stand: base, tube, a knurled height collar ---------- */
  lathe(baseProfile, M.frame, stand);
  mesh(new THREE.TorusGeometry(0.1068, 0.0017, 10, q.segs), M.goldPolish, stand, 0, 0.0154, 0).rotation.x = Math.PI / 2; // the inlay
  lathe([[0, 0], [0.114, 0], [0.1155, 0.0011], [0.1145, 0.0022], [0, 0.0022]], M.rubber, stand, 64); // the rubber foot
  const tubeTop = PIVOT_Y - 0.226;
  mesh(new THREE.CylinderGeometry(0.0086, 0.0092, 0.178 - 0.0245, 32), M.frame, stand, 0, 0.0245 + (0.178 - 0.0245) / 2, 0);
  const collar = add(new THREE.Group(), stand, 0, 0.188, 0);
  knurled(0.0128, 0.02, M.gold, collar, 40);
  mesh(new THREE.CylinderGeometry(0.0063, 0.0063, tubeTop - 0.198, 28), M.frame, stand, 0, 0.198 + (tubeTop - 0.198) / 2, 0);
  mesh(new THREE.CylinderGeometry(0.0082, 0.0066, 0.008, 28), M.goldPolish, stand, 0, tubeTop, 0); // where the tube meets the swivel
  await step();

  /* ---------- the cable: out of the plug, down behind the stand, away across the floor ---------- */
  {
    mesh(new THREE.CylinderGeometry(0.0106, 0.0106, 0.034, 32), M.frame, plug, 0, -0.017, 0);
    mesh(new THREE.TorusGeometry(0.0106, 0.0012, 8, 32), M.goldPolish, plug, 0, -0.003, 0).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.004, 0.009, 0.003), M.gold, plug, 0, -0.01, 0.0108); // the latch
    mesh(new THREE.CylinderGeometry(0.0072, 0.0046, 0.02, 24), M.rubber, plug, 0, -0.044, 0); // the boot
    // the cable leaves the boot along the mic's axis, in the yoke's space
    const toYoke = (v: THREE.Vector3) => v.applyAxisAngle(new THREE.Vector3(1, 0, 0), TILT);
    const out = toYoke(new THREE.Vector3(0, -0.181, 0));
    const dir = toYoke(new THREE.Vector3(0, -1, 0));
    const floor = 0.0034 - PIVOT_Y; // resting on the floor (its radius)
    const pts = [
      out,
      out.clone().addScaledVector(dir, 0.02),
      new THREE.Vector3(0.004, -0.205, -0.075),
      new THREE.Vector3(0.016, -0.245, -0.13),
      new THREE.Vector3(0.035, -0.37, -0.19),
      new THREE.Vector3(0.06, floor + 0.01, -0.27),
      new THREE.Vector3(0.16, floor, -0.38),
      new THREE.Vector3(0.38, floor, -0.52),
      new THREE.Vector3(0.75, floor, -0.62),
      new THREE.Vector3(1.4, floor, -0.6),
      new THREE.Vector3(2.6, floor, -0.45), // well out of every shot
    ];
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), 260, 0.0034, 10), M.rubber, yokeSpace);
  }
  await step();

  /** the set around the mic: none of it is in the "apart" scene */
  const heroOnly: THREE.Object3D[] = [];

  /* ---------- the floor: the page's ivory is behind; the floor here only takes the shadows ---------- */
  const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ color: new THREE.Color(0x2a2927), opacity: 0.17 }));
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.receiveShadow = true;
  scene.add(floorShadow);
  heroOnly.push(floorShadow);
  // the darker, softer shadow right under the base (always there, also without a shadow map)
  const blobTex = keep(new THREE.CanvasTexture(spot("rgba(42,41,39,.55)", "rgba(42,41,39,0)")));
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, toneMapped: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.0006;
  blob.renderOrder = -1;
  scene.add(blob);
  heroOnly.push(blob);
  // the warm glow behind the head, brighter while someone talks
  const haloTex = keep(new THREE.CanvasTexture(spot("rgba(216,178,110,.75)", "rgba(216,178,110,0)")));
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.4 }));
  scene.add(halo);
  heroOnly.push(halo);
  const headCentre = new THREE.Vector3();
  // the name, giant, standing on the floor behind the mic: the first shot's backdrop, which the tour then
  // passes in perspective. Flat gold like the page's gold (not lit, not tone-mapped). It faces the first
  // shot's camera and stands on the line from that camera through the mic, so it opens centred behind it.
  if (hero) {
    const NAME_H = 0.5; // letter height, under the mic's head
    const BACK = 0.85; // how far behind the mic
    const [cx, , cz] = KEYS[0].pos;
    const plinth = add(new THREE.Group(), scene, (-cx * BACK) / cz, 0, -BACK);
    plinth.rotation.y = Math.atan2(cx, cz + BACK);
    heroOnly.push(plinth);
    const plate = nameplate(font);
    const nameTex = keep(new THREE.CanvasTexture(plate.canvas));
    nameTex.colorSpace = THREE.SRGBColorSpace;
    nameTex.anisotropy = 8;
    const fullH = NAME_H / (1 - plate.pad * 2);
    const name = new THREE.Mesh(
      new THREE.PlaneGeometry(fullH * plate.aspect, fullH),
      new THREE.MeshBasicMaterial({ map: nameTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    name.position.y = fullH / 2 - fullH * plate.pad; // the letters' feet on the floor
    name.renderOrder = -2;
    plinth.add(name);
    const footTex = keep(new THREE.CanvasTexture(footShadow()));
    const foot = new THREE.Mesh(
      new THREE.PlaneGeometry(fullH * plate.aspect * 0.98, 0.16),
      new THREE.MeshBasicMaterial({ map: footTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    foot.rotation.x = -Math.PI / 2;
    foot.position.set(0, 0.0005, 0.08);
    foot.renderOrder = -2;
    plinth.add(foot);
  }
  // two wedding bands on the floor: one standing on its edge (the camera flies through it at the end),
  // one lying beside it. Polished gold, comfort-fit: a rounded section, flatter on the inside.
  const ringRim = (rIn: number, rOut: number, half: number) => {
    const pts: THREE.Vector2[] = [];
    const rc = (rIn + rOut) / 2;
    const a = (rOut - rIn) / 2;
    const n = 48;
    for (let i = 0; i <= n; i++) {
      // round the cross-section counter-clockwise (outside up, inside down), so the faces point out
      const t = -Math.PI / 2 + (i / n) * Math.PI * 2;
      const c = Math.cos(t);
      const sn = Math.sin(t);
      const k = c < 0 ? 0.45 : 0.75; // the inside nearly flat, the outside domed
      pts.push(new THREE.Vector2(rc + a * Math.sign(c) * Math.pow(Math.abs(c), k), half * Math.sign(sn) * Math.pow(Math.abs(sn), 0.5)));
    }
    return new THREE.LatheGeometry(pts, q.segs);
  };
  const standing = add(new THREE.Group(), scene, ...RING);
  heroOnly.push(standing);
  const ringFacing = Math.atan2(RING_AXIS[0], RING_AXIS[2]);
  standing.rotation.y = ringFacing + RING_SPIN(0);
  if (set) standing.removeFromParent();
  if (hero) {
    const wordsMap = keep(new THREE.CanvasTexture(ringWords(voiceFont, "#ffffff", "#6e5835")));
    wordsMap.colorSpace = THREE.SRGBColorSpace;
    wordsMap.anisotropy = 8;
    const wordsBump = keep(new THREE.CanvasTexture(ringWords(voiceFont, "#808080", "#000000")));
    wordsBump.anisotropy = 8;
    const engraved = mat({ color: GOLD, metalness: 1, roughness: 0.14, map: wordsMap, bumpMap: wordsBump, bumpScale: 1.2 });
    const ringBand = mesh(ringRim(RING_IN, RING_OUT, RING_HALF), engraved, standing);
    ringBand.rotation.x = Math.PI / 2; // its opening along the axis
    // its partner, lying beside it
    heroOnly.push(mesh(ringRim(0.024, 0.0288, 0.0045), M.goldPolish, scene, RING[0] - 0.08, 0.0045, RING[2] + 0.03));
  }
  await step();

  /* ---------- the "apart" scene: the mic alone on charcoal, its parts apart along its axis ---------- */
  const groups: Record<Part, THREE.Object3D> = { head, capsule, band, body, plug };
  const restY = { head: head.position.y, capsule: capsule.position.y, band: band.position.y, body: body.position.y, plug: plug.position.y };
  const rig = new THREE.Group(); // leans the mic across wide screens, and its top a little away
  // the scanner: a hairline ring of light round the axis, a soft glow round that, and a warm light with them
  const scanner = new THREE.Group();
  const glowMat = (opacity: number) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.08, 0.5), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const scanLine = glowMat(0.95);
  const scanGlow = glowMat(0.14);
  const scanLight = new THREE.PointLight(0xffd79a, 0, 0.4, 2);
  if (apart) {
    for (const o of heroOnly) o.removeFromParent();
    scene.add(rig);
    rig.add(mic); // (out of the yoke)
    stand.removeFromParent(); // the stand, the yoke and the cable
    mic.rotation.set(0, 0, 0);
    for (const [m, tube] of [[scanLine, 0.0006], [scanGlow, 0.0035]] as const) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.076, tube, 8, 160), m);
      r.rotation.x = Math.PI / 2;
      r.renderOrder = 10;
      scanner.add(r);
    }
    scanner.add(scanLight);
    mic.add(scanner);
    // a darker room and a brighter rim: on the charcoal page the charcoal parts read by their edges
    scene.environmentIntensity = 0.8;
    rim.intensity = 3.6;
  }
  await step();

  /* ---------- the "set" scene: the package's cameras on tripods round the mic ----------
     A pool of camera rigs, each a cinema camera on a tripod, made in code like the mic: a charcoal body with
     a gold seam, a lens with a knurled gold focus ring and a dark front glass, a side monitor, a top
     handle, a light that shows it is recording, and a faint cone of gold from the lens to the mic. The
     package says how many stand (choose): they spring up from the floor with a ring of gold and glide
     round to their places. A gimbal camera runs on a curved gold rail behind, where the package has one. */
  type CamRig = { g: THREE.Group; cone: THREE.MeshBasicMaterial; vis: number; ang: number; goal: number };
  const camRigs: CamRig[] = [];
  const RIG_R = 0.8; // how far from the mic they stand
  const RIG_SCALE = 1.4; // like the mic and the rings: a little larger than life
  const tally = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.62, 0.22), toneMapped: false });
  const glass = mat({ color: 0x0c0d10, metalness: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 });
  const screenMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.13, 0.09), toneMapped: false });
  /** a rod from a to b (in the parent's space) */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, m: THREE.Material, parent: THREE.Object3D) => {
    const d = b.clone().sub(a);
    const o = mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 16), m, parent);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return o;
  };
  /** a cinema camera, its lens along +z, its base at the origin */
  const cameraBody = (parent: THREE.Object3D, k = 1) => {
    const c = add(new THREE.Group(), parent);
    c.scale.setScalar(k);
    mesh(new THREE.BoxGeometry(0.09, 0.085, 0.15), M.body, c, 0, 0.0425, 0);
    mesh(new THREE.BoxGeometry(0.0916, 0.0866, 0.006), M.gold, c, 0, 0.0425, 0.03); // the gold seam
    mesh(new THREE.BoxGeometry(0.06, 0.012, 0.1), M.frame, c, 0, -0.006, 0); // the base plate
    // the top handle on two posts
    rod(new THREE.Vector3(0, 0.085, -0.045), new THREE.Vector3(0, 0.112, -0.045), 0.004, 0.004, M.frame, c);
    rod(new THREE.Vector3(0, 0.085, 0.05), new THREE.Vector3(0, 0.112, 0.05), 0.004, 0.004, M.frame, c);
    rod(new THREE.Vector3(0, 0.114, -0.06), new THREE.Vector3(0, 0.114, 0.07), 0.0062, 0.0062, M.rubber, c);
    // the lens: a barrel stepping out to its hood, a knurled gold focus ring, the front glass
    const lens = add(new THREE.Group(), c, 0, 0.044, 0.075);
    lens.rotation.x = Math.PI / 2;
    lathe([[0, 0], [0.026, 0], [0.026, 0.03], [0.028, 0.032], [0.028, 0.062], [0.031, 0.064], [0.033, 0.084], [0.03, 0.086], [0.024, 0.08]], M.body, lens, 48);
    knurled(0.0292, 0.016, M.gold, lens).position.y = 0.047;
    const front = mesh(new THREE.CircleGeometry(0.0245, 40), glass, lens, 0, 0.079, 0);
    front.rotation.x = -Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.0305, 0.0014, 8, 48), M.goldPolish, lens, 0, 0.0855, 0).rotation.x = Math.PI / 2;
    // the monitor, folded out on the left, and the eyepiece at the back
    const mon = add(new THREE.Group(), c, -0.047, 0.06, 0.03);
    mon.rotation.y = -0.5;
    mesh(new THREE.BoxGeometry(0.004, 0.048, 0.07), M.frame, mon, 0, 0, -0.035);
    mesh(new THREE.PlaneGeometry(0.06, 0.04), screenMat, mon, -0.0022, 0, -0.035).rotation.y = -Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.04, 20), M.rubber, c, 0.022, 0.062, -0.09).rotation.x = Math.PI / 2;
    // recording
    const led = mesh(new THREE.SphereGeometry(0.0042, 14, 10), tally, c, 0.03, 0.08, 0.072);
    led.castShadow = false;
    return c;
  };
  /** a tripod: three legs from the head, gold locks at their joints, rubber feet, a pan arm */
  const tripod = (parent: THREE.Object3D) => {
    const HEAD = 0.42;
    const top = new THREE.Vector3(0, HEAD - 0.02, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const foot = new THREE.Vector3(Math.cos(a) * 0.13, 0.008, Math.sin(a) * 0.13);
      const knee = top.clone().lerp(foot, 0.5);
      rod(top, knee, 0.0072, 0.0072, M.frame, parent);
      rod(knee, foot, 0.0052, 0.0052, M.frame, parent);
      rod(knee.clone().lerp(top, 0.04), knee.clone().lerp(foot, 0.04), 0.0086, 0.0086, M.gold, parent); // the lock
      mesh(new THREE.SphereGeometry(0.009, 12, 8), M.rubber, parent, foot.x, 0.006, foot.z);
    }
    mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 16), M.frame, parent, 0, HEAD - 0.08, 0); // the centre column
    knurled(0.011, 0.014, M.gold, parent, 32).position.y = HEAD - 0.05;
    mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.022, 32), M.frame, parent, 0, HEAD + 0.005, 0); // the pan head
    rod(new THREE.Vector3(0.01, HEAD + 0.01, -0.02), new THREE.Vector3(0.03, HEAD - 0.03, -0.17), 0.0042, 0.0042, M.frame, parent); // its arm
    rod(new THREE.Vector3(0.026, HEAD - 0.022, -0.14), new THREE.Vector3(0.031, HEAD - 0.031, -0.18), 0.0068, 0.0068, M.rubber, parent);
    return HEAD + 0.016;
  };
  const coneGeo = new THREE.ConeGeometry(0.15, 0.5, 40, 1, true);
  coneGeo.rotateX(-Math.PI / 2); // its tip at the lens, opening toward the mic
  coneGeo.translate(0, 0, 0.25);
  const coneMat = () =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.72, 0.36), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  /** the angles round the mic where n cameras stand (0 = straight toward the viewer) */
  const camAngles = (n: number) => (n <= 1 ? [-0.95] : n === 2 ? [-1.0, 1.0] : n === 3 ? [-1.05, 1.05, Math.PI] : [-1.05, 1.05, 2.45, -2.45]);
  let camsWanted = 0;
  let gimbalWanted = false;
  let gimbalVis = 0;
  const gimbalRig = new THREE.Group();
  const RAIL_R = 1.08;
  const RAIL = [2.35, 3.95]; // the rail's ends (angles round the mic, behind it)
  if (set) {
    for (let i = 0; i < 4; i++) {
      const g = add(new THREE.Group(), scene);
      const inner = add(new THREE.Group(), g);
      inner.scale.setScalar(RIG_SCALE);
      const headY = tripod(inner);
      cameraBody(add(new THREE.Group(), inner, 0, headY, 0));
      const cone = coneMat();
      const c = mesh(coneGeo, cone, inner, 0, headY + 0.044, 0.16);
      c.castShadow = c.receiveShadow = false;
      c.renderOrder = 5;
      c.rotation.x = 0.1; // down a little, to the guests' heads
      g.visible = false;
      g.scale.setScalar(0);
      camRigs.push({ g, cone, vis: 0, ang: camAngles(4)[i], goal: camAngles(4)[i] });
      if (i % 2) await step();
    }
    // the rail: a curved gold tube on low posts, sleepers under it
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const a = lerp(RAIL[0], RAIL[1], i / 48);
      railPts.push(new THREE.Vector3(Math.sin(a) * RAIL_R, 0.05, Math.cos(a) * RAIL_R));
    }
    for (const dr of [-0.035, 0.035]) {
      const pts = railPts.map((p) => p.clone().multiplyScalar((RAIL_R + dr) / RAIL_R).setY(0.05));
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.0055, 10), M.goldPolish, gimbalRig);
    }
    for (let i = 0; i <= 8; i++) {
      const a = lerp(RAIL[0], RAIL[1], i / 8);
      const s = mesh(new THREE.BoxGeometry(0.11, 0.012, 0.022), M.frame, gimbalRig, Math.sin(a) * RAIL_R, 0.04, Math.cos(a) * RAIL_R);
      s.rotation.y = a;
      if (i % 4 === 0) mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.04, 12), M.frame, gimbalRig, Math.sin(a) * RAIL_R, 0.02, Math.cos(a) * RAIL_R);
    }
    // the dolly and the gimbal on it: a charcoal cart, a gold yoke that holds a smaller camera level
    const dolly = add(new THREE.Group(), gimbalRig);
    mesh(new THREE.BoxGeometry(0.12, 0.024, 0.1), M.frame, dolly, 0, 0.068, 0);
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 16), M.frame, dolly, 0, 0.16, 0);
    const yoke = add(new THREE.Group(), dolly, 0, 0.24, 0);
    rod(new THREE.Vector3(-0.055, -0.005, 0), new THREE.Vector3(0.055, -0.005, 0), 0.006, 0.006, M.gold, yoke);
    rod(new THREE.Vector3(-0.055, -0.005, 0), new THREE.Vector3(-0.055, 0.06, 0), 0.006, 0.006, M.gold, yoke);
    rod(new THREE.Vector3(0.055, -0.005, 0), new THREE.Vector3(0.055, 0.06, 0), 0.006, 0.006, M.gold, yoke);
    cameraBody(add(new THREE.Group(), yoke, 0, 0.012, 0), 0.75);
    gimbalRig.userData.dolly = dolly;
    gimbalRig.scale.setScalar(0);
    gimbalRig.visible = false;
    scene.add(gimbalRig);
    // the shadow has more to cover: the whole ring of cameras
    if (q.shadow) {
      const sc = key.shadow.camera;
      sc.left = sc.bottom = -1.5;
      sc.right = sc.top = 1.5;
      sc.updateProjectionMatrix();
    }
  }
  /** springs up past full size and settles (0..1 in, 0..1 out) */
  const backOut = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2));
  const rigStep = (now: number, dt: number) => {
    const t = (now - t0) / 1000;
    const goals = camAngles(camsWanted);
    camRigs.forEach((r, i) => {
      const want = i < camsWanted ? 1 : 0;
      r.vis = still ? want : r.vis + (want - r.vis) * (1 - Math.exp(-dt / 170));
      if (i < camsWanted) r.goal = goals[i];
      r.ang = still ? r.goal : r.ang + (r.goal - r.ang) * (1 - Math.exp(-dt / 380));
      const s = backOut(r.vis);
      r.g.visible = s > 0.002;
      r.g.scale.setScalar(s);
      r.g.position.set(Math.sin(r.ang) * RIG_R, 0, Math.cos(r.ang) * RIG_R);
      r.g.rotation.y = r.ang + Math.PI; // its lens to the mic
      r.cone.opacity = 0.07 * r.vis * (0.85 + 0.15 * Math.sin(t * 2 + i));
    });
    tally.color.setRGB(0.9 * (0.6 + 0.4 * (Math.sin(t * 3.2) > 0 ? 1 : 0.35)), 0.6, 0.2);
    gimbalVis = still ? +gimbalWanted : gimbalVis + (+gimbalWanted - gimbalVis) * (1 - Math.exp(-dt / 200));
    const gs = backOut(gimbalVis);
    gimbalRig.visible = gs > 0.002;
    gimbalRig.scale.setScalar(gs);
    // the gimbal glides along its rail and back, always turned to the mic
    const a = lerp(RAIL[0], RAIL[1], 0.5 + 0.42 * Math.sin(still ? 0 : t * 0.45));
    const dolly = gimbalRig.userData.dolly as THREE.Group;
    dolly.position.set(Math.sin(a) * RAIL_R, 0, Math.cos(a) * RAIL_R);
    dolly.rotation.y = a + Math.PI;
  };
  await step();

  /* ---------- the hero's floor: gold dust that answers the voice, and rings of gold where things land ----------
     Fine gold dust lies round the stand. It lifts in standing waves with the voice (like sand on a sounding
     plate), and a ripple runs out through it from wherever something lands: the mic dropping in when the
     page first shows it, or a tap on the floor, a thin gold ring spreading with it. The dust is placed from
     a fixed seed, so the still pictures match. */
  type Ripple = { x: number; z: number; at: number; amp: number; ring?: THREE.Mesh };
  const ripples: Ripple[] = [];
  const RIPPLE_SPEED = 0.42; // metres a second
  const DUST_N = apart ? 0 : { high: 1800, mid: 1100, low: 500 }[opts.tier];
  const dustBase = new Float32Array(DUST_N * 3); // x, z, a phase of its own
  const dustPos = new Float32Array(DUST_N * 3);
  const dustCol = new Float32Array(DUST_N * 3);
  const dustGeo = new THREE.BufferGeometry();
  const dustGold = new THREE.Color(0xc9a055);
  {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < DUST_N; i++) {
      const r = 0.135 + 0.62 * Math.pow(rnd(), 1.6); // thicker near the base
      const a = rnd() * Math.PI * 2;
      dustBase[i * 3] = Math.cos(a) * r;
      dustBase[i * 3 + 1] = Math.sin(a) * r;
      dustBase[i * 3 + 2] = rnd() * Math.PI * 2;
    }
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeo.setAttribute("color", new THREE.BufferAttribute(dustCol, 3).setUsage(THREE.DynamicDrawUsage));
  const grain = (() => {
    const [c, g] = canvasOf(32, 32);
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.45, "rgba(255,255,255,.9)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return c;
  })();
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ size: 0.0065, map: keep(new THREE.CanvasTexture(grain)), vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }),
  );
  dust.frustumCulled = false;
  if (DUST_N) scene.add(dust);
  const ringPool = apart
    ? []
    : [0, 1, 2].map(() => {
        const m = new THREE.Mesh(
          new THREE.RingGeometry(0.972, 1, 160),
          new THREE.MeshBasicMaterial({ color: 0xc6a15b, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
        );
        m.rotation.x = -Math.PI / 2;
        m.position.y = 0.0012;
        m.visible = false;
        m.renderOrder = -1;
        scene.add(m);
        return m;
      });
  /** something landed at (x, z) on the floor */
  const ripple = (x: number, z: number, amp: number, now: number) => {
    const ring = ringPool.find((m) => !m.visible) ?? ringPool[0];
    for (const r of ripples) if (r.ring === ring) r.ring = undefined;
    if (ripples.length > 4) ripples.shift();
    ripples.push({ x, z, at: now, amp, ring });
    if (ring) {
      ring.visible = true;
      ring.position.x = x;
      ring.position.z = z;
    }
  };
  const dustStep = (now: number) => {
    if (!DUST_N) return;
    const t = (now - t0) / 1000;
    for (let k = ripples.length - 1; k >= 0; k--) {
      const rp = ripples[k];
      const age = (now - rp.at) / 1000;
      if (age > 2.6) {
        if (rp.ring) rp.ring.visible = false;
        ripples.splice(k, 1);
        continue;
      }
      if (rp.ring) {
        rp.ring.scale.setScalar(0.02 + RIPPLE_SPEED * age);
        (rp.ring.material as THREE.MeshBasicMaterial).opacity = 0.95 * Math.exp(-age * 1.5) * Math.min(1, age * 14);
      }
    }
    const v = 0.3 + voice; // the room is never quite silent
    for (let i = 0; i < DUST_N; i++) {
      const x0 = dustBase[i * 3];
      const z0 = dustBase[i * 3 + 1];
      const ph = dustBase[i * 3 + 2];
      const d = Math.hypot(x0, z0);
      let lift = v * 0.0032 * Math.max(0, Math.sin(d * 70 - t * 6.5 + ph * 0.2)) * Math.exp(-d * 2.2);
      let x = x0;
      let z = z0;
      for (const rp of ripples) {
        const age = (now - rp.at) / 1000;
        const dx = x0 - rp.x;
        const dz = z0 - rp.z;
        const dd = Math.hypot(dx, dz) || 1e-4;
        const front = dd - (0.02 + RIPPLE_SPEED * age);
        const h = rp.amp * Math.exp(-age * 1.4) * Math.exp(-(front * front) / 0.0012);
        lift += h;
        x += (dx / dd) * h * 0.9; // and pushed out a little ahead of it
        z += (dz / dd) * h * 0.9;
      }
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = 0.0015 + lift;
      dustPos[i * 3 + 2] = z;
      const glint = 0.85 + Math.min(1.4, lift * 170) + 0.18 * Math.sin(t * 1.7 + ph * 3);
      dustCol[i * 3] = dustGold.r * glint;
      dustCol[i * 3 + 1] = dustGold.g * glint;
      dustCol[i * 3 + 2] = dustGold.b * glint;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.color.needsUpdate = true;
  };

  /* the mic drops in the first time the page shows it, and lands with a ripple (draw starts it) */
  const DROP_H = 0.55;
  let dropAt = -1;
  let landed = true;
  const dropStep = (now: number) => {
    if (dropAt < 0) return;
    const a = (now - dropAt) / 1000;
    const FALL = 0.46;
    let y = 0;
    if (a < 0) y = DROP_H;
    else if (a < FALL) y = DROP_H * (1 - (a / FALL) ** 2); // falling, faster and faster
    else if (a < FALL + 0.2) y = 0.009 * Math.sin((Math.PI * (a - FALL)) / 0.2); // one small bounce
    else dropAt = -1;
    if (a >= FALL && !landed) {
      landed = true;
      ripple(0, 0, 0.014, now);
    }
    stand.position.y = y;
    (blob.material as THREE.MeshBasicMaterial).opacity = clamp01(1 - y * 2.2);
  };

  /* Drag across the mic to turn it; let go and it drifts back. A tap on the floor sends a ripple. Touch
     keeps scrolling up and down (pan-y): only a sideways drag turns it. */
  let spin = 0;
  let spinGoal = 0;
  let held = false;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floorHit = new THREE.Vector3();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** forgets a drag in progress (off the page: park) */
  let resetDrag = () => {};
  const tapFloor = (cx: number, cy: number) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(floorPlane, floorHit) && Math.hypot(floorHit.x, floorHit.z) < 0.9) ripple(floorHit.x, floorHit.z, 0.009, performance.now());
  };
  if (!still) {
    canvas.style.touchAction = "pan-y";
    canvas.style.cursor = "grab";
    let downX = 0;
    let downY = 0;
    let from = 0;
    let moved = false;
    let id = -1;
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || id !== -1) return; // (a second finger leaves the first one's drag alone)
      id = e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
      from = spin;
      moved = false;
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      // released somewhere else (no capture is taken before a sideways move): the press is over
      if (e.pointerType === "mouse" && !(e.buttons & 1)) return up(e, false);
      const dx = e.clientX - downX;
      if (!moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - downY)) {
        moved = true;
        held = true;
        canvas.setPointerCapture(id);
        canvas.style.cursor = "grabbing";
      }
      if (moved) spinGoal = from + dx * 0.009;
    });
    function up(e: PointerEvent, here = true) {
      if (e.pointerId !== id) return;
      id = -1;
      if (moved) {
        held = false;
        spinGoal = 0;
        canvas.style.cursor = "grab";
      } else if (here && e.type === "pointerup" && !apart && Math.hypot(e.clientX - downX, e.clientY - downY) <= 6) tapFloor(e.clientX, e.clientY);
    }
    canvas.addEventListener("pointerup", (e) => up(e));
    canvas.addEventListener("pointercancel", (e) => up(e));
    resetDrag = () => {
      id = -1;
      moved = false;
      held = false;
      spinGoal = spin = 0;
      canvas.style.cursor = "grab";
    };
  }

  /* ---------- the camera path ---------- */
  const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.pos)), false, "centripetal");
  const lookCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.look)), false, "centripetal");
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  /** where along the path (0..1 of the keys) the camera is at scroll p, with holds and easing */
  const pathAt = (p: number) => {
    const n = KEYS.length - 1;
    for (let i = 0; i < n; i++) {
      const leave = KEYS[i].at + KEYS[i].hold;
      const arrive = KEYS[i + 1].at;
      if (p < leave) return i / n;
      if (p < arrive) return (i + smooth((p - leave) / (arrive - leave))) / n;
    }
    return 1;
  };
  const keyAt = (u: number, k: "fov" | "fit" | "ty" | "tx" | "wy") => {
    const f = u * (KEYS.length - 1);
    const i = Math.min(KEYS.length - 2, Math.floor(f));
    return lerp(KEYS[i][k], KEYS[i + 1][k], f - i);
  };

  /* ---------- running it ---------- */
  let progress = 0;
  let compiled = false; // no frame is drawn before the shaders are compiled (see warmUp)
  let shown = 0; // the progress the camera has caught up to (eases out scroll jumps)
  /** the next scroll position is taken at once, not eased to: just mounted, or back on the page (attach) */
  let jumpNext = true;
  /** no frame until the first scroll position has come in: just mounted (else the first frame would be
      drawn, and the mic dropped in, as if at the top of the page), or back on the page (attach) */
  let waitForScroll = true;
  const columnQ = window.matchMedia("(min-width: 900px) and (min-aspect-ratio: 21/20)"); // as in site.css: the words in a left column
  // as in site.css: a phone on its side (or a narrow landscape window), the opening words in a column on the left
  const shortQ = window.matchMedia("(max-height: 500px) and (min-aspect-ratio: 1/1), (max-width: 899px) and (min-aspect-ratio: 3/2)");
  /* the opening words (site.css .hero__copy, along the bottom on a portrait screen): the top of them as a share
     of the stage's height, so the opening shot can be framed into the room above them (0: not known), and
     the bar's room at the top (the panel's padding: 52 px and the notch) */
  let copyEl: HTMLElement | null = null;
  let room = 0;
  let barRoom = 0;
  const measureRoom = () => {
    const panel = host.parentElement;
    room = copyEl && h && panel && copyEl.offsetParent === panel ? copyEl.offsetTop / h : 0;
    barRoom = room && panel ? (parseFloat(getComputedStyle(panel).paddingTop) || 52) / h : 0;
  };
  const watchCopy = () => {
    copyEl = hero ? (host.parentElement?.querySelector<HTMLElement>(".hero__copy") ?? null) : null;
    if (copyEl) ro.observe(copyEl); // (its height changes as the fonts come in)
  };
  let w = 0;
  let h = 0;
  let raf = 0;
  let visible = true;
  let last = performance.now();
  const t0 = last;
  let voice = 0; // how loud the mic is hearing someone, eased
  let facing = 0; // the way the mic turns to face whoever is talking, eased
  let firstFrame: (() => void) | null = null;

  const resize = () => {
    const nw = host.clientWidth;
    const nh = host.clientHeight;
    if (!nw || !nh) return;
    // (also called when only the opening words change size: the canvas is only resized when it has to be)
    if (nw !== w || nh !== h) {
      w = nw;
      h = nh;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
    }
    measureRoom();
    request();
  };

  /* the ring's opening as the page sees it, for the wedding photo shown through it (site.css .hero__thru):
     --ring-x/--ring-y its centre and --ring-r its inner radius, in CSS pixels; once the camera has
     passed through, the opening is the whole screen */
  const ringAt = new THREE.Vector3(...RING);
  const ringAxis = new THREE.Vector3(...RING_AXIS);
  const ringEdge = new THREE.Vector3();
  const ringScreen = new THREE.Vector3();
  const ringOnPage = () => {
    // the picture's timing, by where the camera has got to (not the scroll), so it stays with the ring
    const t = thruAt(shown);
    put("--thru", t.thru.toFixed(3));
    put("--iris", t.iris.toFixed(3));
    put("--flash", t.flash.toFixed(3));
    put("--st", t.st.toFixed(3));
    if (host.hasAttribute("data-open") !== t.open) host.toggleAttribute("data-open", t.open);
    if (shown <= 0.8) {
      for (const k of ["--ring-x", "--ring-y", "--ring-r"]) put(k, null);
      return;
    }
    const through = ringAxis.dot(ringScreen.copy(camera.position).sub(ringAt)) < 0;
    let x = w / 2;
    let y = h / 2;
    let rad = Math.hypot(w, h);
    if (!through) {
      camera.updateMatrixWorld();
      ringScreen.copy(ringAt).project(camera);
      x = ((ringScreen.x + 1) / 2) * w;
      y = ((1 - ringScreen.y) / 2) * h;
      // the inner edge straight above the centre (the opening is upright: the axis is level)
      ringEdge.copy(ringAt).setY(ringAt.y + RING_IN).project(camera);
      rad = Math.min(Math.hypot(w, h), Math.hypot(((ringEdge.x - ringScreen.x) / 2) * w, ((ringEdge.y - ringScreen.y) / 2) * h));
    }
    put("--ring-x", `${x.toFixed(1)}px`);
    put("--ring-y", `${y.toFixed(1)}px`);
    put("--ring-r", `${rad.toFixed(1)}px`);
  };
  /** a custom property on the host, written only when it changes (null: removed) */
  const written = new Map<string, string | null>();
  const put = (k: string, v: string | null) => {
    if (written.get(k) === v && host.style.getPropertyValue(k) === (v ?? "")) return;
    written.set(k, v);
    if (v === null) host.style.removeProperty(k);
    else host.style.setProperty(k, v);
  };
  const THRU_KEYS = ["--ring-x", "--ring-y", "--ring-r", "--thru", "--iris", "--flash", "--st"];
  const PAGE_KEYS = apart ? APART.flatMap((_, i) => [`--x${i}`, `--y${i}`, `--r${i}`]) : set ? [] : THRU_KEYS;

  const pose = (now: number, dt: number) => {
    const t = (now - t0) / 1000;
    // the mic turns toward whoever is talking (the side the camera is on), and breathes
    const toward = Math.atan2(camera.position.x, camera.position.z) * 0.6 + (still ? 0 : Math.sin(t * 0.23) * 0.05);
    facing = still ? toward : facing + (toward - facing) * (1 - Math.exp(-dt / 270));
    // a drag turns it on top of that, closely while held, drifting home once let go
    spin += (spinGoal - spin) * (1 - Math.exp(-dt / (held ? 60 : 700)));
    stand.rotation.y = facing + (set ? 0 : spin); // (the set: a drag takes the camera round instead)
    if (!apart) {
      dropStep(now);
      dustStep(now);
    }
    if (set) rigStep(now, dt);
    // the ring spins on its edge, slowing, and stops with its opening to the camera
    standing.rotation.y = ringFacing + RING_SPIN(shown);
    // a voice: syllables (fast), words (slower), breaths between phrases
    const talking = apart || set || speakerAt(shown) >= 0; // apart and the set: a voice throughout
    const syll = Math.abs(Math.sin(t * 8.7) * Math.sin(t * 3.1 + 1.2));
    const phrase = clamp01(0.55 + 0.6 * Math.sin(t * 0.9 + (speakerAt(shown) === 1 ? 2 : 0)));
    const goal = still ? (talking ? 0.6 : 0.1) : talking ? (0.25 + 0.75 * syll) * phrase : 0.08 + 0.04 * Math.sin(t * 1.3);
    voice += (goal - voice) * (still ? 1 : 1 - Math.exp(-dt / 67));
    M.led.color.setRGB(0.4 + voice * 2.4, 0.28 + voice * 1.5, 0.1 + voice * 0.45);
    (M.film as THREE.MeshStandardMaterial).emissiveIntensity = voice * 0.35;
    mic.updateWorldMatrix(true, false);
    headCentre.set(0, 0.14, 0);
    mic.localToWorld(headCentre);
    // half a metre behind the head as the camera sees it, sized to look the same from any distance
    const away = headCentre.distanceTo(camera.position);
    halo.position.copy(headCentre).addScaledVector(headCentre.clone().sub(camera.position).normalize(), 0.5);
    halo.scale.setScalar((0.9 + voice * 0.12) * ((away + 0.5) / Math.max(0.2, away)) * Math.min(1, away / 1.2 + 0.25));
    (halo.material as THREE.SpriteMaterial).opacity = 0.32 + voice * 0.4;
  };

  /** the camera on its tour (the hero), by where it has got to along the keys */
  const aimTour = (now: number) => {
    const u = pathAt(shown);
    posCurve.getPoint(u, camPos);
    lookCurve.getPoint(u, camLook);
    // a hand-held camera: the slightest drift
    if (!still) {
      const s = (now - t0) / 1000;
      camPos.x += Math.sin(s * 0.53) * 0.004;
      camPos.y += Math.sin(s * 0.71 + 1) * 0.003;
    }
    // tall screens: widen the wide shots (stepping back a little too) and move the picture (ty)
    const a = camera.aspect || 1;
    const wide = columnQ.matches ? clamp01((a - 0.95) / 0.3) : 0; // where the words stand along the bottom
    // squarer wide screens (4:3 up to nearly 16:9): the words' right column starts nearer the middle, where the
    // rings lie in the opening shot (the only one with `wy`), so that shot steps back and lifts a little
    const squarer = wide * clamp01((1.75 - a) / 0.4) * (keyAt(u, "wy") / KEYS[0].wy);
    let widen = (a < 1.2 ? 1 + (Math.pow(1.2 / a, 0.72) - 1) * keyAt(u, "fit") : 1) * (1 + 0.14 * squarer);
    // the words along the bottom (portrait, and narrow screens up to 3:2): the opening shot framed into the room
    // between the bar (52 px and the notch) and the opening words.
    // Measured on a 390 × 844 phone: the mic and its name stand 0.677 / (widen × step-back) of the screen tall,
    // their middle 0.021 of it (at that size) above the view's; they fill 77% of the room, a little above its
    // middle. It only ever steps back from the shot above (which keeps the name's width on screen).
    const w0 = clamp01(1 - u * (KEYS.length - 1)); // 1 at the opening shot, 0 by the next
    let roomShift: number | null = null;
    if (hero && room > 0 && w0 > 0 && !columnQ.matches && !shortQ.matches) {
      const top = barRoom;
      const fill = 0.77 * Math.max(0.12, room - top);
      const need = (-0.88 + Math.sqrt(0.7744 + 0.48 * (0.677 / fill))) / 0.24; // widen × (1 + 0.12 (widen − 1)) = 0.677 / fill
      const W = Math.max(widen, need);
      const g = 0.677 / (W * (1 + 0.12 * (W - 1)));
      roomShift = 0.5 - ((top + room) / 2 - 0.02 + 0.021 * (g / 0.257));
      widen = lerp(widen, W, w0);
    }
    camera.fov = (2 * Math.atan(Math.tan((keyAt(u, "fov") * Math.PI) / 360) * widen) * 180) / Math.PI;
    if (a < 1.2) camPos.lerp(camLook, -(widen - 1) * 0.12);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    // close to the ring the camera is a macro lens: bring the near plane in with it
    camera.near = Math.min(0.01, Math.max(0.0015, camPos.distanceTo(ringAt) * 0.2));
    // a phone on its side: the opening shot stands right of the words (gone by the next shot; site.css keeps their
    // column clear of 0.74 of the width, where the stills put the mic too), and the picture otherwise keeps to the
    // middle (the captions all stand on the left there) without the wide screen's lift
    const side = shortQ.matches ? 0.24 * w0 : keyAt(u, "tx") * wide;
    let shift = (a < 1 ? keyAt(u, "ty") * clamp01((1 - a) / 0.4) : 0) + (shortQ.matches ? 0 : keyAt(u, "wy") * wide) + 0.06 * squarer;
    if (roomShift !== null) shift = lerp(shift, roomShift, w0);
    if (Math.abs(shift) > 0.001 || Math.abs(side) > 0.001) camera.setViewOffset(w, h, -w * side, h * shift, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };

  /* the "apart" scene: the parts move apart along the axis, the mic turning slowly, the scanner rising;
     the camera stays in front, a little above, far enough back to keep all of it (and the labels' room) */
  const axisPoint = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  let scanAt = 0; // the scanner's height on the axis (in the mic's space), for the labels
  const aimApart = (now: number) => {
    const t = (now - t0) / 1000;
    const { open, scan } = apartAt(shown);
    for (const k of Object.keys(groups) as Part[]) groups[k].position.y = restY[k] + OPEN[k] * open;
    const lo = lerp(SPAN_SHUT[0], SPAN_OPEN[0], open);
    const hi = lerp(SPAN_SHUT[1], SPAN_OPEN[1], open);
    mic.position.y = -(lo + hi) / 2; // kept centred as it opens
    // turning as it opens, to face the camera once apart (the capsule's film, the names on the band), swaying
    mic.rotation.y = -1.3 * (1 - open) + (still ? 0 : Math.sin(t * 0.35) * 0.22) + spin;
    scanAt = lerp(lo - 0.03, hi + 0.03, scan);
    scanner.position.y = scanAt;
    const glow = Math.sin(Math.PI * scan); // in and out at the ends
    scanner.visible = glow > 0.002;
    scanLine.opacity = 0.95 * glow;
    scanGlow.opacity = 0.14 * glow;
    scanLight.intensity = 0.035 * glow;
    // wide screens lean it across, top to the right, so it runs corner to corner between the labels
    const a = camera.aspect || 1;
    const lean = 0.4 * clamp01((a - 0.9) / 0.7);
    rig.rotation.set(-0.12, 0, -lean);
    const fov = 30;
    const tan = Math.tan((fov * Math.PI) / 360);
    // the camera pulls back as it opens, keeping all of it in a share of the screen's height: most of it
    // on wide screens (the words are in the corner it leans away from), below the words on tall ones;
    // on tall screens never so close that the labels at its sides lose their room
    const fill = a < 1 ? 0.62 : 0.8;
    const needH = Math.max(0.5, (hi - lo) * Math.cos(lean) + 0.12 * Math.sin(lean)) / fill;
    const d = Math.max(needH / 2 / tan, 0.62 / 2 / (tan * a));
    camPos.set(0, 0.16, d);
    if (!still) {
      camPos.x += Math.sin(t * 0.53) * 0.004;
      camPos.y += Math.sin(t * 0.71 + 1) * 0.003;
    }
    camera.fov = fov;
    camera.near = 0.05;
    camera.position.copy(camPos);
    camera.lookAt(0, 0, 0);
    // on tall screens the words take the top: the mic sits in the space below them
    // (wide: a little to the right, clear of the words' last word)
    camera.setViewOffset(w, h, -w * 0.05 * clamp01((a - 0.9) / 0.7), -h * (a < 1 ? 0.15 : 0.03), w, h);
    camera.updateProjectionMatrix();
  };
  /* where each label points, for the page (site.css .apart__tag): --x<i>/--y<i> in CSS pixels, the edge
     of the part on the label's side; --r<i> 0..1, how far the label has drawn (as the scanner passes) */
  const partsOnPage = () => {
    camera.updateMatrixWorld();
    mic.updateWorldMatrix(true, true);
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    APART.forEach((l, i) => {
      const g = groups[l.part];
      axisPoint.set(0, l.y, 0);
      const local = g.position.y + l.y; // its height on the axis, in the mic's space
      g.localToWorld(axisPoint).addScaledVector(camRight, l.r * l.side).project(camera);
      put(`--x${i}`, `${(((axisPoint.x + 1) / 2) * w).toFixed(1)}px`);
      put(`--y${i}`, `${(((1 - axisPoint.y) / 2) * h).toFixed(1)}px`);
      put(`--r${i}`, smooth(clamp01((scanAt - local) / 0.05)).toFixed(3));
    });
  };

  /* the "set" scene: seen from above at three quarters, coming round a little as the page scrolls past it
     (and as far again as a drag takes it), framed to keep the whole ring of cameras; on wide screens the
     words are on the left, so the set stands to the right of them */
  const aimSet = (now: number) => {
    const t = (now - t0) / 1000;
    const a = camera.aspect || 1;
    const wide = columnQ.matches ? 1 : 0; // as in site.css: the words in a column on the left
    const az = lerp(0.62, -0.38, shown) + spin * 0.9 + (still ? 0 : Math.sin(t * 0.19) * 0.04);
    const el = lerp(0.47, 0.33, shown);
    const fov = 30;
    const tan = Math.tan((fov * Math.PI) / 360);
    const needW = a < 1 ? 1.85 : 2.55; // phones let the far cameras run off the sides
    const d = Math.max(1.32 / 2 / tan, needW / 2 / (tan * a * (1 - 0.5 * wide)));
    camLook.set(0, 0.34, 0);
    camPos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(camLook);
    if (!still) {
      camPos.x += Math.sin(t * 0.53) * 0.006;
      camPos.y += Math.sin(t * 0.71 + 1) * 0.004;
    }
    camera.fov = fov;
    camera.near = 0.05;
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    // (tall screens: a little lower, nearer the package names under it)
    camera.setViewOffset(w, h, -w * 0.23 * wide, a < 1 ? -h * 0.06 : 0, w, h);
    camera.updateProjectionMatrix();
  };

  const draw = (now: number) => {
    const dt = Math.min(64, now - last);
    last = now;
    shown = still ? progress : shown + (progress - shown) * (1 - Math.exp(-dt / 110));
    if (Math.abs(progress - shown) < 1e-4) shown = progress;
    if (apart) aimApart(now);
    else if (set) aimSet(now);
    else aimTour(now);

    pose(now, dt);
    // the end of the scroll: the mic fades into the page (filter, not opacity: the canvas's own fade-in
    // on reveal is an opacity transition, which would lag the scroll)
    if (apart) partsOnPage();
    else if (hero) ringOnPage();
    // through the ring, the page's picture covers the stage (home.ts); the mic goes, to save the drawing
    const fade = !hero ? 1 : 1 - smooth(clamp01((shown - 0.95) / 0.02));
    const f = fade < 0.999 ? `opacity(${fade.toFixed(3)})` : "";
    if (canvas.style.filter !== f) canvas.style.filter = f;
    // the shadows move only as slowly as the stand turns: every other frame is plenty
    if (q.shadow > 0 && (still || shadowFrame++ % (shadowsLive ? 2 : 6) === 0)) renderer.shadowMap.needsUpdate = true;
    // faded right out at the end of the pin: nothing to draw (until the scroll comes back)
    if (fade > 0.001 || !part.frame || firstFrame) renderer.render(scene, camera);
    if (!part.frame) {
      part.frame = 1;
      report();
    }
    if (firstFrame) {
      const done = firstFrame;
      firstFrame = null;
      // the first time the page shows the mic (the canvas fades in from now), it drops in from above
      if (!still && hero && progress < 0.02) {
        dropAt = now + 260;
        landed = false;
      }
      done();
    }
  };

  /* The governor: frames that keep running long (under 25 a second on average over 2.5 s) step the
     quality down, never back up: sharpness, then the shadow map, then sharpness again. When nothing
     is left, the page is told to show the still pictures instead. Each frame counts for 250 ms at most,
     so a single hitch can't tip a window, yet a device slow all along is caught. */
  let shadowsLive = q.shadow > 0;
  let shadowFrame = 0;
  let slowSent = false;
  let governing = false; // from the moment the stage is shown (ready): loading is not the device
  let lastLoop = 0;
  let elapsed = 0;
  let judged = 0;
  let frames = 0;
  const freshWindow = () => {
    lastLoop = elapsed = judged = frames = 0;
  };
  const setDpr = (d: number) => {
    dpr = d;
    renderer.setPixelRatio(d);
    resize();
  };
  const stepDown = () => {
    if (dpr > 1.01) setDpr(Math.max(1, dpr * 0.8));
    else if (shadowsLive) {
      // the shadows redrawn less often: turning them off would change the lights, and every
      // material would compile again on a device that is already struggling
      shadowsLive = false;
    } else if (dpr > 0.76) setDpr(0.75);
    else if (!slowSent) {
      slowSent = true;
      hooks.slow?.();
    }
    freshWindow();
  };
  const govern = (now: number) => {
    if (opts.fixed || still || !governing) return; // a tier asked for in the address (?stage=) is kept
    const dt = now - lastLoop;
    const fresh = !lastLoop;
    lastLoop = now;
    if (fresh) return;
    elapsed += dt;
    judged += Math.min(dt, 250);
    frames++;
    if (elapsed < 2500) return;
    const mean = judged / frames;
    elapsed = judged = frames = 0;
    if (mean > 40) stepDown();
  };

  const loop = (now: number) => {
    raf = 0;
    if (waitForScroll) return; // (setProgress asks for the frame again)
    govern(now);
    // the governor may just have told the page to give up (hooks.slow), and the page may stop the stage
    // there and then: nothing more is drawn on a renderer that has been let go
    if (stopped) return;
    draw(now);
    if (visible && !still) raf = requestAnimationFrame(loop);
  };
  function request() {
    if (!raf && visible && compiled && !stopped) raf = requestAnimationFrame(loop);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  watchCopy();
  let seen = true; // on screen (the tab may still be hidden)
  const io = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    visible = seen && !document.hidden;
    if (visible) {
      last = performance.now();
      freshWindow();
      request();
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });
  io.observe(host);
  const onVis = () => {
    visible = seen && !document.hidden;
    if (visible) {
      freshWindow();
      request();
    }
  };
  document.addEventListener("visibilitychange", onVis);
  let stopped = false;

  /* Shaders are compiled before any frame needs them. Where the GPU compiles in the background
     (KHR_parallel_shader_compile) three.js does it without holding up the page. Elsewhere they are
     done a material at a time, each followed by a breath, so the page never freezes for the whole set
     at once; asking for a program's uniforms is what makes the driver finish it there and then. */
  const parallel = renderer.extensions.has("KHR_parallel_shader_compile");
  const asked = new Set<object>();
  const finishLinks = () => {
    for (const p of renderer.info.programs ?? []) {
      if (asked.has(p)) continue;
      asked.add(p);
      (p as unknown as { getUniforms?(): unknown }).getUniforms?.();
    }
  };
  const sent = new Set<THREE.Texture>();
  const sendTextures = (m: THREE.Material) => {
    for (const v of Object.values(m)) {
      if (v instanceof THREE.Texture && !sent.has(v) && v.image) {
        sent.add(v);
        renderer.initTexture(v);
      }
    }
  };
  const warmUp = async () => {
    const firstUse = new Map<THREE.Material, THREE.Object3D>(); // one object per material
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) if (!firstUse.has(mm)) firstUse.set(mm, o);
    });
    if (parallel) await renderer.compileAsync(scene, camera, scene).catch(() => undefined);
    for (const [m, o] of firstUse) {
      if (stopped) return;
      if (!parallel) {
        renderer.compile(o, camera, scene);
        finishLinks();
      }
      sendTextures(m);
      part.warm = Math.min(1, part.warm + 1 / firstUse.size);
      report();
      await tick();
    }
    part.warm = 1;
    report();
  };

  /* Off the page and back (engine.ts keeps a loaded stage while the visitor is on other pages). */
  let parked = false;
  const park = () => {
    if (parked || stopped) return;
    parked = true;
    seen = false;
    visible = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    canvas.remove();
    resetDrag();
    // nothing of where the visitor left it stays on the page (the photo layer, if Next keeps the markup)
    for (const k of PAGE_KEYS) host.style.removeProperty(k);
    host.removeAttribute("data-open");
    written.clear();
  };
  const attach = (into: HTMLElement) => {
    if (stopped || !parked) return;
    parked = false;
    host = into;
    into.appendChild(canvas);
    ro.observe(into);
    watchCopy();
    io.observe(into);
    document.addEventListener("visibilitychange", onVis);
    seen = true;
    visible = !document.hidden;
    jumpNext = true; // (else the camera would ease back from where the visitor left it)
    waitForScroll = true; // and nothing is drawn from the old place before the page says where it is now
    last = performance.now();
    freshWindow();
    resize();
  };

  // the shaders, a material at a time; then the first frame, and the stage is ready
  await warmUp();
  const ready = new Promise<void>((done) => {
    firstFrame = () => {
      part.build = part.warm = part.frame = 1;
      report();
      governing = true;
      freshWindow();
      done();
    };
  });
  compiled = true;
  resize();
  request();

  return {
    setProgress(p: number) {
      progress = clamp01(p);
      // off screen the camera is where the scroll is, so coming back doesn't replay the way there
      if (!seen || jumpNext) shown = progress;
      jumpNext = false;
      waitForScroll = false;
      request();
    },
    ready,
    park,
    attach,
    choose(cameras: number, gimbal: boolean) {
      if (!set) return;
      const n = Math.max(0, Math.min(camRigs.length, Math.round(cameras)));
      if (n === camsWanted && gimbal === gimbalWanted) return;
      const before = camsWanted;
      camsWanted = n;
      gimbalWanted = gimbal;
      // a ring of gold out from the mic, and one where a new camera lands
      const now = performance.now();
      ripple(0, 0, 0.012, now);
      const goals = camAngles(n);
      for (let i = before; i < Math.min(n, before + 2); i++) ripple(Math.sin(goals[i]) * RIG_R, Math.cos(goals[i]) * RIG_R, 0.008, now);
      request();
    },
    stop() {
      stopped = true;
      parked = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      const mats = new Set<THREE.Material>();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mm = m.material;
        if (Array.isArray(mm)) mm.forEach((x) => mats.add(x));
        else if (mm) mats.add(mm);
      });
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      for (const k of PAGE_KEYS) host.style.removeProperty(k);
      host.removeAttribute("data-open");
    },
  };
}
