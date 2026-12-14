/* The opening scene: a small film stage set up at a wedding. Two chairs face each other on a
   woven rug, a mic in front of each; in them sit her mize and his mize (the bride's and the
   groom's closest friends; she in a black suit, he in blue), being interviewed. Behind them hang ivory drapes
   with tibeb borders, a gold ring, flowers and string lights; around them stand the softboxes
   and cameras of the crew, on the lawn of a garden at dusk, with the wedding guests celebrating all round.

   The set is built here in code; the two figures are model files and the guests a photo (public/stage).
   Scrolling the page moves the camera from shot to shot (see KEYS); at the end the garden brightens to
   white so it melts into the linen ribbon below. Loaded only after the page has finished loading (see home.ts). */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MarchingCubes } from "three/addons/objects/MarchingCubes.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { asset } from "./assets";

export type Stage = {
  /** 0 = the opening wide shot, 1 = the end of the pinned scroll */
  setProgress(p: number): void;
  stop(): void;
  /** off the page, everything kept loaded, so coming back to it is instant (see engine.ts) */
  park(): void;
  /** back onto the page, inside this host */
  attach(host: HTMLElement): void;
  /** settles once the two figures are in (or have failed to load, or took too long) */
  ready: Promise<void>;
};

/** how much a device can draw (engine.ts picks it; devices that can't draw it get a still picture) */
export type Tier = "high" | "mid" | "low";
type Quality = { dpr: number; aa: boolean; shadow: number; post: boolean; physical: boolean };
const QUALITY: Record<Tier, Quality> = {
  // big screens: sharp, soft shadows, the glow and the shallow focus
  high: { dpr: 1.75, aa: true, shadow: 1024, post: true, physical: true },
  // phones and tablets
  mid: { dpr: 1.6, aa: true, shadow: 512, post: false, physical: true },
  // weak GPUs, small memory: one pixel per pixel, no shadow maps (the soft blobs stay), plain materials
  low: { dpr: 1, aa: false, shadow: 0, post: false, physical: false },
};
/** what the page hears from the stage while it loads and runs; the functions may be swapped later (engine.ts) */
export type StageHooks = {
  /** 0..1, only ever rising */
  progress?(f: number): void;
  /** frames still run long after every step down: the page should show the still picture instead */
  slow?(): void;
};
export type StageOptions = { still: boolean; tier: Tier; hooks: StageHooks; /** keep the tier: no stepping down (?stage= in the address) */ fixed?: boolean };

/** a moment for the page between the pieces of the build, so no one piece holds it up for long */
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

type V3 = [number, number, number];

/* ---------- camera path: one key per shot, reached at `at`, held for `hold` ----------
   On tall (phone) screens: `fit` is how far the view widens to keep the shot's width (1 for the
   wide shots, little for close-ups, which suit a tall screen), and `ty` moves the picture up (+)
   or down (-) by that share of the screen: faces into the top third, the opening set under the title.
   On wide screens `tx` moves the picture right by that share of the width (the opening set beside the words). */
type Key = { pos: V3; look: V3; fov: number; at: number; hold: number; fit: number; ty: number; tx: number; dof: number };
const KEYS: Key[] = [
  { pos: [0, 1.98, 6.9], look: [0, 1.12, -0.35], fov: 31, at: 0, hold: 0.07, fit: 1, ty: -0.15, tx: 0.17, dof: 0 }, // the whole set, under the title
  { pos: [1.62, 1.38, 1.02], look: [-0.86, 1.18, -0.06], fov: 23, at: 0.24, hold: 0.09, fit: 0.25, ty: 0.19, tx: 0, dof: 1 }, // her, past his shoulder
  { pos: [0.05, 1.18, 2.35], look: [0, 1.08, -0.3], fov: 30, at: 0.43, hold: 0, fit: 0.6, ty: 0.08, tx: 0, dof: 0.5 }, // swinging round the front
  { pos: [-1.62, 1.38, 1.02], look: [0.86, 1.18, -0.06], fov: 23, at: 0.55, hold: 0.09, fit: 0.25, ty: 0.19, tx: 0, dof: 1 }, // him, past her shoulder
  { pos: [2.15, 0.58, 2.55], look: [-0.25, 1.06, -0.55], fov: 30, at: 0.78, hold: 0.04, fit: 0.7, ty: 0.05, tx: 0, dof: 0.45 }, // low, the whole set
  { pos: [0, 4.9, 7.0], look: [0, 0.05, 1.0], fov: 36, at: 0.95, hold: 0.05, fit: 1, ty: 0, tx: 0, dof: 0 }, // up and away, into white
];

/** who is talking at a point of the scroll: 0 = her, 1 = him, -1 = they take turns */
const speakerAt = (p: number) => (p > 0.12 && p < 0.44 ? 0 : p >= 0.44 && p < 0.7 ? 1 : -1);

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ---------- colours ---------- */
const GOLD = 0xd6b06a;
/* The set's own colours: the beige, slate and gold of the Canva "beige and brown" page (sampled
   13 Dec), a warm brown and a blush. No flag colours (green, yellow and red) anywhere on the set. */
const PAL = {
  cream: "#f2ece4",
  beige: "#e3deda",
  slate: "#374550",
  gold: "#d0a464",
  goldDeep: "#b48a52",
  brown: "#6b4a36",
  blush: "#dba8a2",
  blushDeep: "#c4847f",
  rose: "#e9c2bc",
};
const SKIN_HER = 0x8a5536;
const SKIN_HIM = 0x6b3f28;
const HAIR = 0x15100c;
const GRASS = new THREE.Color("#5d6a2e");
// the photo of the guests (public/stage/garden-dusk.webp) was baked to end in exactly these two colours:
// plain sky along its top edge and plain lawn along its bottom edge, so it meets the sky and the lawn here
const DUSK_SKY = new THREE.Color("#3b4c78");
const FAR_LAWN = new THREE.Color("#3e3c10");
const WHITE = new THREE.Color("#f8f3e8"); // the page ivory (--paper). Exact on the plain path; the rich path's tone mapping greys it a little.

export async function mountStage(host: HTMLElement, opts: StageOptions): Promise<Stage> {
  const q = QUALITY[opts.tier];
  const canvas = document.createElement("canvas");
  canvas.className = "hero__canvas";
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.aa, powerPreference: "high-performance" });
  const manager = new THREE.LoadingManager(); // the figures' download, started early in build()
  try {
    return await build(host, opts, q, canvas, renderer, manager);
  } catch (e) {
    // a build that fails part way (low memory, say) must not leave a canvas, a GL context or a download behind
    manager.abort();
    canvas.remove();
    renderer.dispose();
    renderer.forceContextLoss();
    throw e;
  }
}

async function build(host: HTMLElement, opts: StageOptions, q: Quality, canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer, manager: THREE.LoadingManager): Promise<Stage> {
  const { still, hooks } = opts;
  /* Loading progress for the page: the build, the figures' bytes, the shaders, the first frame.
     The build and the download run side by side, so this is a weighted sum, reported only as it rises. */
  const part = { build: 0, bytes: 0, warm: 0, frame: 0 };
  let told = 0;
  const report = () => {
    const f = part.build * 0.25 + part.bytes * 0.5 + part.warm * 0.2 + part.frame * 0.05;
    if (f > told + 0.004 || (f >= 1 && told < 1)) {
      told = f;
      hooks.progress?.(Math.min(1, f));
    }
  };
  const BUILD_STEPS = 17;
  let builtSteps = 0;
  /** one piece of the build done: report it and let the page breathe */
  const step = () => {
    part.build = Math.min(1, ++builtSteps / BUILD_STEPS);
    report();
    return tick();
  };
  // bytes of each figure file so far (their sizes, until the server says)
  const got = new Map<string, [number, number]>([["her", [0, 1_090_000]], ["him", [0, 980_000]]]);
  const onBytes = (k: string) => (e: ProgressEvent) => {
    got.set(k, [e.loaded, e.lengthComputable && e.total ? e.total : got.get(k)![1]]);
    let a = 0;
    let b = 0;
    for (const [l, t] of got.values()) {
      a += Math.min(l, t);
      b += t;
    }
    part.bytes = a / b;
    report();
  };
  // the two figures (about 3 MB): fetched while the rest is built; skipped when the visitor saves data
  // figure files fully downloaded (decoding may still be under way). A Set, because GLTFLoader and its
  // FileLoader both report the same url: once fetched, once parsed.
  const filesIn = new Set<string>();
  manager.onProgress = (url) => {
    if (url.endsWith(".glb")) filesIn.add(url);
  };
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  const figuresLoading: Promise<[GLTF, GLTF] | null> = saveData
    ? Promise.resolve(null)
    : (() => {
        const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
        return Promise.all([loader.loadAsync(asset("her.glb"), onBytes("her")), loader.loadAsync(asset("him.glb"), onBytes("him"))]).then(
          (pair) => pair,
          () => null,
        );
      })();
  // the guests (150 KB), wanted even when data is being saved: without them the garden is empty
  const guestsLoading: Promise<THREE.Texture | null> = new THREE.TextureLoader(manager).loadAsync(asset("garden-dusk.webp")).then(
    (t) => t,
    () => null,
  );
  if (saveData) part.bytes = 1;
  const rich = q.post; // the glow and the shallow focus cost a second pass
  let dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = q.shadow > 0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // redrawn every third frame (see draw), the set barely moves
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = DUSK_SKY.clone();
  // the lawn fades into the far lawn of the photo; the photo itself takes no fog
  scene.fog = new THREE.Fog(FAR_LAWN.clone(), 7, 15);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
  // reflections from a soft white room, made in code, so metal, marble and velvet catch the light
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTex = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = 0.2;

  const textures: THREE.Texture[] = [];
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  /* ---------- painted textures ---------- */
  const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, colour = true) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!, w, h);
    const t = new THREE.CanvasTexture(c);
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    textures.push(t);
    return t;
  };

  // a seeded random, so the weave and the flowers come out the same every time
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  /** a separate seeded random, for things whose count depends on the device (the rest stays put) */
  const seeded = (start: number) => {
    let s = start;
    return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  };

  /** fine cotton weave: tiny light and dark specks over the base colour */
  const weave = (g: CanvasRenderingContext2D, w: number, h: number, base: string, amount = 0.05) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / 40; i++) {
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${amount})` : `rgba(60,40,20,${amount})`;
      g.fillRect(rnd() * w, rnd() * h, 2, 1 + rnd() * 2);
    }
  };

  /** a horizontal tibeb band (the woven border of habesha clothes): gold edges, diamonds, zigzags */
  const tibeb = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.fillStyle = PAL.cream;
    g.fillRect(0, 0, w, h);
    g.fillStyle = PAL.gold;
    g.fillRect(0, 0, w, h * 0.09);
    g.fillRect(0, h * 0.91, w, h * 0.09);
    const d = h * 0.56;
    g.lineWidth = Math.max(1, h * 0.035);
    g.strokeStyle = PAL.goldDeep;
    for (const zy of [0.2, 0.8]) {
      g.beginPath();
      for (let i = 0; i <= w / (h * 0.12); i++) g.lineTo(i * h * 0.12, h * (zy + (i % 2 ? 0.04 : -0.04)));
      g.stroke();
    }
    for (let i = 0; i * d < w + d; i++) {
      const cx = i * d + d / 2;
      const cy = h / 2;
      const dia = (r: number, fill: string) => {
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(cx, cy - r);
        g.lineTo(cx + r * 0.8, cy);
        g.lineTo(cx, cy + r);
        g.lineTo(cx - r * 0.8, cy);
        g.closePath();
        g.fill();
      };
      dia(h * 0.27, PAL.gold);
      dia(h * 0.17, PAL.cream);
      dia(h * 0.1, i % 2 ? PAL.slate : PAL.blushDeep);
      g.fillStyle = PAL.gold;
      g.beginPath();
      g.arc(cx + d / 2, cy, h * 0.05, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };
  /** the same band running down the cloth, centred on x */
  const tibebDown = (g: CanvasRenderingContext2D, cx: number, y: number, bw: number, len: number) => {
    g.save();
    g.translate(cx + bw / 2, y);
    g.rotate(Math.PI / 2);
    tibeb(g, 0, 0, len, bw);
    g.restore();
  };

  /** a normal map from a painted height map (light = raised), tiling */
  const bumpy = (size: number, height: (g: CanvasRenderingContext2D, w: number, h: number) => void, strength: number, repeat: number) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d", { willReadFrequently: true })!; // read back below: kept off the GPU
    height(g, size, size);
    const src = g.getImageData(0, 0, size, size).data;
    const out = g.createImageData(size, size);
    const at = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
        const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * size + x) * 4;
        out.data[i] = (-dx / l) * 127.5 + 127.5;
        out.data[i + 1] = (dy / l) * 127.5 + 127.5;
        out.data[i + 2] = (1 / l) * 127.5 + 127.5;
        out.data[i + 3] = 255;
      }
    g.putImageData(out, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = anisotropy;
    textures.push(t);
    return t;
  };
  const weaveN = bumpy(128, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    const k = 8; // over-under threads
    for (let y = 0; y < h; y += k)
      for (let x = 0; x < w; x += k) {
        const over = ((x + y) / k) % 2 === 0;
        const grd = over ? g.createLinearGradient(x, y, x + k, y) : g.createLinearGradient(x, y, x, y + k);
        grd.addColorStop(0, "#5a5a5a");
        grd.addColorStop(0.5, "#d8d8d8");
        grd.addColorStop(1, "#5a5a5a");
        g.fillStyle = grd;
        g.fillRect(x, y, k, k);
      }
  }, 1.6, 22);
  await step();
  const napN = bumpy(256, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},0.08)`;
      g.beginPath();
      g.arc(rnd() * w, rnd() * h, 2 + rnd() * 6, 0, Math.PI * 2);
      g.fill();
    }
  }, 1.2, 3);
  await step();
  // a braid: little chevrons running along it (u = along the braid)
  const braidN = bumpy(128, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    g.lineWidth = 10;
    for (let x = -h; x < w + h; x += 16) {
      g.strokeStyle = "#e0e0e0";
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + h / 2, h / 2);
      g.lineTo(x, h);
      g.stroke();
      g.strokeStyle = "#303030";
      g.beginPath();
      g.moveTo(x + 8, 0);
      g.lineTo(x + 8 + h / 2, h / 2);
      g.lineTo(x + 8, h);
      g.stroke();
    }
  }, 2.4, 1);
  braidN.repeat.set(26, 1);
  await step();
  const woodMap = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#4a2f1f";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${rnd() > 0.5 ? "120,80,50" : "30,18,10"},${0.15 + rnd() * 0.25})`;
      g.lineWidth = 1 + rnd() * 3;
      const x0 = rnd() * w;
      g.beginPath();
      g.moveTo(x0, 0);
      g.bezierCurveTo(x0 + (rnd() - 0.5) * 30, h * 0.33, x0 + (rnd() - 0.5) * 30, h * 0.66, x0 + (rnd() - 0.5) * 20, h);
      g.stroke();
    }
  });
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;

  await step();
  /* The suit jacket on a lathe-turned torso (u = 0 and u = 1 meet at the centre front, v = 1 at
     the collar): black wool, the white shirt showing in a V between satin lapels, two buttons. */
  const jacketMap = paint(1024, 1024, (g, w, h) => {
    weave(g, w, h, "#18181c", 0.035);
    const vDepth = h * 0.46;
    for (const side of [0, 1]) {
      const x0 = side ? w : 0;
      const dir = side ? -1 : 1;
      // satin lapel: from the shoulder to the top button
      g.fillStyle = "#26262c";
      g.beginPath();
      g.moveTo(x0, vDepth + h * 0.02);
      g.lineTo(x0 + dir * w * 0.1, 0);
      g.lineTo(x0 + dir * w * 0.155, 0);
      g.lineTo(x0 + dir * w * 0.12, h * 0.2);
      g.lineTo(x0 + dir * w * 0.055, h * 0.26);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.08)";
      g.lineWidth = 2;
      g.stroke();
      // the shirt
      g.fillStyle = "#f4f2ee";
      g.beginPath();
      g.moveTo(x0, vDepth);
      g.lineTo(x0 + dir * w * 0.075, 0);
      g.lineTo(x0, 0);
      g.closePath();
      g.fill();
      // buttons
      g.fillStyle = "#0b0b0d";
      for (const y of [0.53, 0.68]) {
        g.beginPath();
        g.arc(x0, h * y, w * 0.012, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
  await step();
  // drapes on the backdrop: vertical tibeb at both edges and a band near the floor
  const drapeMap = paint(512, 1024, (g, w, h) => {
    weave(g, w, h, "#f6f1e7", 0.04);
    tibebDown(g, w * 0.05, 0, w * 0.1, h);
    tibebDown(g, w * 0.95, 0, w * 0.1, h);
    tibeb(g, 0, h * 0.86, w, h * 0.05);
  });
  await step();
  /* The rug: round and woven in the set's colours (a slate border, cream fields, a rose band, a ring
     of blush roses), a pile that catches the light up close, and a cotton fringe all round. */
  const RUG_R = 1.6; // the woven part (m)
  const RUG_OUT = 1.68; // to the fringe's ends
  const fringe: [number, number][] = []; // each thread's angle and length (as a share of the half-width)
  const rugMap = paint(1024, 1024, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = (RUG_R / RUG_OUT) * (w / 2);
    // the fringe: threads out from under the edge. The colour is opaque all over (thread-coloured
    // between the threads) and the fringe's shape is cut by rugAlpha, so edges never filter to black.
    g.fillStyle = "#e8ded0";
    g.fillRect(0, 0, w, h);
    g.lineCap = "round";
    g.lineWidth = 2.4;
    for (let i = 0; i < 560; i++) {
      const a = (i / 560) * Math.PI * 2 + (rnd() - 0.5) * 0.004;
      const len = (0.78 + rnd() * 0.22) * (w / 2 - R - 3);
      fringe.push([a, len / (w / 2)]);
      g.strokeStyle = rnd() > 0.5 ? "#efe7da" : "#e2d6c4";
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6));
      g.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len));
      g.stroke();
    }
    const rings: [number, string][] = [
      [1, PAL.slate], [0.935, PAL.gold], [0.922, PAL.cream], [0.8, PAL.gold], [0.79, PAL.rose],
      [0.64, PAL.gold], [0.63, PAL.cream], [0.27, PAL.slate], [0.235, PAL.gold], [0.225, PAL.blush], [0.1, PAL.cream],
    ];
    for (const [f, c] of rings) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(cx, cy, f * R, 0, Math.PI * 2);
      g.fill();
    }
    // diamonds round the outer cream band, blush and slate in turn
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      g.save();
      g.translate(cx + Math.cos(a) * R * 0.861, cy + Math.sin(a) * R * 0.861);
      g.rotate(a);
      g.fillStyle = i % 2 ? PAL.slate : PAL.blushDeep;
      g.beginPath();
      g.moveTo(0, -R * 0.034);
      g.lineTo(R * 0.026, 0);
      g.lineTo(0, R * 0.034);
      g.lineTo(-R * 0.026, 0);
      g.fill();
      g.restore();
    }
    // a ring of small roses in the cream field: five blush petals round a gold heart
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const x = cx + Math.cos(a) * R * 0.45;
      const y = cy + Math.sin(a) * R * 0.45;
      for (let k = 0; k < 5; k++) {
        const pa = a + (k / 5) * Math.PI * 2;
        g.fillStyle = k % 2 ? PAL.blush : PAL.rose;
        g.beginPath();
        g.ellipse(x + Math.cos(pa) * R * 0.018, y + Math.sin(pa) * R * 0.018, R * 0.019, R * 0.011, pa, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = PAL.gold;
      g.beginPath();
      g.arc(x, y, R * 0.008, 0, Math.PI * 2);
      g.fill();
    }
    // the pile: short fibres, lighter and darker, over the woven part, and a darker bound edge
    g.save();
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.clip();
    for (let i = 0; i < 52000; i++) {
      g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.07)" : "rgba(60,40,25,0.07)";
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    g.strokeStyle = "rgba(20,24,30,0.35)";
    g.lineWidth = 7;
    g.beginPath();
    g.arc(cx, cy, R - 3, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  });
  // the rug's outline: the woven disc and the fringe's threads, drawn a little bolder than in colour so
  // they stay above alphaTest in the smaller mipmaps
  const rugAlpha = paint(512, 512, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = (RUG_R / RUG_OUT) * (w / 2);
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    g.fillStyle = g.strokeStyle = "#fff";
    g.beginPath();
    g.arc(cx, cy, R - 1, 0, Math.PI * 2);
    g.fill();
    g.lineCap = "round";
    g.lineWidth = 1.7;
    for (const [a, len] of fringe) {
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3));
      g.lineTo(cx + Math.cos(a) * (R + len * (w / 2)), cy + Math.sin(a) * (R + len * (w / 2)));
      g.stroke();
    }
  }, false);
  // a mic grille's perforations
  const grilleN = bumpy(64, (g, w, h) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#000";
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        g.beginPath();
        g.arc((x + (y % 2) * 0.5) * (w / 8), (y + 0.5) * (h / 8), w / 8 / 3.2, 0, Math.PI * 2);
        g.fill();
      }
  }, 2.5, 1);
  grilleN.repeat.set(12, 4);
  // the pile's relief (tiling), so the rug reads as wool, not print
  const pileN = bumpy(256, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},0.2)`;
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
  }, 2.2, 16);
  await step();
  // the mesob (a woven basket with a pointed lid): coloured bands and zigzags, v runs up
  const mesobMap = paint(512, 1024, (g, w, h) => {
    const bands = [PAL.cream, PAL.slate, PAL.cream, PAL.blush, PAL.gold, PAL.cream, PAL.brown, PAL.cream, PAL.slate, PAL.gold, PAL.cream, PAL.blushDeep];
    const bh = h / bands.length;
    bands.forEach((c, i) => {
      g.fillStyle = c;
      g.fillRect(0, i * bh, w, bh);
      if (i % 3 === 1) {
        g.fillStyle = PAL.cream;
        for (let x = 0; x < w; x += bh) {
          g.beginPath();
          g.moveTo(x, i * bh + bh);
          g.lineTo(x + bh / 2, i * bh + bh * 0.25);
          g.lineTo(x + bh, i * bh + bh);
          g.fill();
        }
      }
    });
    for (let i = 0; i < 20000; i++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "40,25,10"},0.12)`;
      g.fillRect(rnd() * w, rnd() * h, 4, 2);
    }
  });
  await step();
  const marbleMap = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#f3f0ea";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(120,110,100,.22)";
    for (let i = 0; i < 9; i++) {
      g.lineWidth = 1 + rnd() * 2.5;
      g.beginPath();
      g.moveTo(rnd() * w, 0);
      g.bezierCurveTo(rnd() * w, h * 0.3, rnd() * w, h * 0.7, rnd() * w, h);
      g.stroke();
    }
  });
  await step();
  // mown grass: light and dark blades (grey, tinted by the lawn's colour), tiling
  const floorMap = paint(512, 512, (g, w, h) => {
    g.fillStyle = "#c8c8c8";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 150 + Math.floor(rnd() * 105);
      g.strokeStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.4})`;
      g.lineWidth = 1 + rnd();
      const x = rnd() * w;
      const y = rnd() * h;
      const len = 3 + rnd() * 6;
      const lean = (rnd() - 0.5) * 3;
      for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) {
        if (x + dx < -8 || x + dx > w + 8 || y + dy < -8 || y + dy > h + 8) continue; // copies across the edges keep it seamless
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.lineTo(x + dx + lean, y + dy - len);
        g.stroke();
      }
    }
  }, true);
  floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(36, 36);
  await step();
  const blobMap = paint(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, "rgba(0,0,0,.38)");
    grd.addColorStop(0.55, "rgba(0,0,0,.14)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
  const glowMap = paint(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, "rgba(255,214,150,1)");
    grd.addColorStop(0.25, "rgba(255,190,110,.45)");
    grd.addColorStop(1, "rgba(255,170,80,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });

  await step();
  /* ---------- materials ---------- */
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  // woven cotton: a soft sheen at grazing angles and the weave in the surface
  const cotton = (p: THREE.MeshPhysicalMaterialParameters) =>
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.82, sheen: 0.55, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xffffff), normalMap: weaveN, normalScale: new THREE.Vector2(0.35, 0.35), ...p });
  const skinOf = (c: number, faces = false) =>
    new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.52, sheen: faces ? 0.12 : 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffd8bf), vertexColors: faces });
  const M = {
    floor: std({ color: GRASS.clone(), roughness: 0.95, map: floorMap }),
    jacket: cotton({ map: jacketMap, roughness: 0.62, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x8c8c9c) }),
    suit: cotton({ color: 0x18181c, roughness: 0.62, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x8c8c9c), side: THREE.DoubleSide }),
    shirt: cotton({ color: 0xf4f2ee, roughness: 0.7, side: THREE.DoubleSide }),
    shoe: new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 }),
    skinHer: skinOf(SKIN_HER),
    skinHim: skinOf(SKIN_HIM),
    faceHer: skinOf(SKIN_HER, true),
    faceHim: skinOf(SKIN_HIM, true),
    braid: new THREE.MeshPhysicalMaterial({ color: HAIR, roughness: 0.5, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(0x6b4a35), normalMap: braidN, normalScale: new THREE.Vector2(0.9, 0.9) }),
    brow: std({ color: 0x1c140f, roughness: 0.85 }),
    eyeWhite: new THREE.MeshPhysicalMaterial({ color: 0xf6f0e8, emissive: 0x3a3632, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }),
    pupil: new THREE.MeshPhysicalMaterial({ color: 0x050403, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 }),
    teeth: new THREE.MeshPhysicalMaterial({ color: 0xf2ece2, roughness: 0.35, clearcoat: 0.6 }),
    iris: new THREE.MeshPhysicalMaterial({ color: 0x6a4325, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }),
    gold: std({ color: GOLD, metalness: 1, roughness: 0.32 }),
    brass: std({ color: 0xb98f4a, metalness: 1, roughness: 0.42 }),
    velvet: new THREE.MeshPhysicalMaterial({ color: 0xd2a39a, roughness: 0.8, sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(0xffe2da), normalMap: napN, normalScale: new THREE.Vector2(0.25, 0.25) }), // blush velvet
    walnut: std({ color: 0xffffff, map: woodMap, roughness: 0.42 }),
    black: std({ color: 0x1b1b1d, roughness: 0.55, metalness: 0.2 }),
    matte: std({ color: 0x25282e, roughness: 0.92, normalMap: weaveN, normalScale: new THREE.Vector2(0.5, 0.5), side: THREE.DoubleSide }), // the softboxes' fabric
    micBody: std({ color: 0x1c1c1f, metalness: 0.55, roughness: 0.34 }),
    grille: std({ color: 0x4a4a50, metalness: 0.75, roughness: 0.42, normalMap: grilleN, normalScale: new THREE.Vector2(0.9, 0.9) }),
    clay: std({ color: 0x1e1713, roughness: 0.48 }),
    china: new THREE.MeshPhysicalMaterial({ color: 0xf7f4ef, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
    marble: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: marbleMap, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.1 }),
    rug: std({ color: 0xffffff, map: rugMap, alphaMap: rugAlpha, normalMap: pileN, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.95, alphaTest: 0.4 }),
    mesob: std({ color: 0xffffff, map: mesobMap, roughness: 0.9 }),
    drape: cotton({ map: drapeMap, roughness: 0.9, sheen: 0.35, side: THREE.DoubleSide }),
    leaf: std({ color: 0x4f6b3a, roughness: 0.7 }),
    straw: std({ color: 0xa47e55, roughness: 0.85 }), // the woven ring the jebena sits on
    rose: new THREE.MeshPhysicalMaterial({ color: 0xe0a8a1, roughness: 0.55, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffe6e0) }),
    ketema: std({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }), // coloured per blade
    petal: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.55, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xfff0ec), side: THREE.DoubleSide }), // coloured per petal
    diffuser: new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.6, 2.5, 2.3) }), // brighter than white, so it glows
    screen: new THREE.MeshBasicMaterial({ color: 0x9fb4c4 }),
    bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(5, 3.4, 1.8) }),
    tally: new THREE.MeshBasicMaterial({ color: 0xff3b30 }),
    blob: new THREE.MeshBasicMaterial({ map: blobMap, transparent: true, depthWrite: false }),
  };
  if (!q.physical) {
    // the same look without sheen and clearcoat: much cheaper to compile and to draw on a weak GPU
    const plain = M as Record<string, THREE.Material>;
    for (const k of Object.keys(plain)) {
      const m = plain[k];
      if (!(m instanceof THREE.MeshPhysicalMaterial)) continue;
      plain[k] = std({ color: m.color, map: m.map, normalMap: m.normalMap, normalScale: m.normalScale, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive, vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity });
      m.dispose();
    }
  }

  /* ---------- small builders ---------- */
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const up = new THREE.Vector3(0, 1, 0);
  /** a round rod from a to b */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, parent: THREE.Object3D, r2 = r) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const o = mesh(new THREE.CylinderGeometry(r2, r, d.length(), 10), m, parent);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(up, d.normalize());
    return o;
  };
  /** a soft contact shadow on the floor */
  const blob = (parent: THREE.Object3D, x: number, z: number, sx: number, sz = sx) => {
    const o = mesh(new THREE.PlaneGeometry(1, 1), M.blob, parent, x, 0.003, z);
    o.rotation.x = -Math.PI / 2;
    o.scale.set(sx, sz, 1);
    o.renderOrder = 1;
    return o;
  };
  /** a body part turned on a lathe from [radius, height] pairs, flattened front to back */
  const lathe = (pts: [number, number][], m: THREE.Material, parent: THREE.Object3D, sx = 1, sz = 1, segs = 40) => {
    const o = mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs), m, parent);
    o.scale.set(sx, 1, sz);
    return o;
  };
  /* Cloth that falls along a path in the body's side view (y, z): a tube whose cross-section
     (half-width w, half-depth d) changes along it, with soft folds that grow towards the hem.
     u = 0 is the front (top of the lap, then the front of the fall), v runs from the waist down. */
  const drapeAlong = (path: [number, number][], w: number[], d: number[], folds: number, m: THREE.Material, parent: THREE.Object3D) => {
    const curve = new THREE.CatmullRomCurve3(path.map(([y, z]) => new THREE.Vector3(0, y, z)));
    const along = 72;
    const round = 56;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const X = new THREE.Vector3(1, 0, 0);
    const at = (arr: number[], t: number) => {
      const f = t * (arr.length - 1);
      const i = Math.min(arr.length - 2, Math.floor(f));
      return lerp(arr[i], arr[i + 1], smooth(f - i));
    };
    for (let i = 0; i <= along; i++) {
      const t = i / along;
      const c = curve.getPointAt(t);
      const T = curve.getTangentAt(t);
      const N = new THREE.Vector3().crossVectors(T, X).normalize();
      const W = at(w, t);
      const D = at(d, t);
      for (let j = 0; j <= round; j++) {
        const a = (j / round) * Math.PI * 2;
        const s = Math.sin(a);
        const k = Math.cos(a);
        // a slightly squared ellipse, so the lap reads flat on top
        const sx = Math.sign(s) * Math.pow(Math.abs(s), 0.8);
        const sk = Math.sign(k) * Math.pow(Math.abs(k), 0.8);
        const fold = 1 + 0.045 * t * t * Math.sin(a * folds + t * 2);
        const p = c.clone().addScaledVector(X, W * sx * fold).addScaledVector(N, D * sk * fold);
        pos.push(p.x, p.y, p.z);
        uv.push(j / round, 1 - t);
      }
    }
    for (let i = 0; i < along; i++)
      for (let j = 0; j < round; j++) {
        const a = i * (round + 1) + j;
        const b = a + round + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return mesh(g, m, parent);
  };
  /* A flat band of cloth along a 3D path (swags of fabric).
     `out` gives, for each point, the direction the cloth's face looks; the band is `width` wide. */
  const band = (pts: THREE.Vector3[], width: number, out: (p: THREE.Vector3) => THREE.Vector3, m: THREE.Material, parent: THREE.Object3D, repeat = 1) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const n = 90;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = curve.getPointAt(t);
      const T = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(T, out(p)).normalize().multiplyScalar(width / 2);
      pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
      uv.push(t * repeat, 0, t * repeat, 1);
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return mesh(g, m, parent);
  };

  await step();
  /* ---------- the garden: a lawn, and the guests on a curved screen round the back half ----------
     The photo (2048 x 768) wraps 180 degrees at 7 m from a point in front of the set, wide enough for
     the side close-ups, which look almost straight across (its ends stay out of frame up to 21:9
     screens). Its guests' feet (79% down the photo) stand a little above the ground, so they read as
     standing further back on the same lawn. Above and below the photo the screen goes on in its plain
     edge colours (the texture clamps). */
  let guestsIn = false; // the photo is in and its program made (see guestsUp)
  const guests = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true });
  const guestScreen = (() => {
    const r = 7;
    const cz = 1.8;
    const tall = (r * Math.PI) / (2048 / 768); // the photo's height at its own proportions
    const bottom = 0.3 - tall * (160 / 768); // the feet row is 160 px above the photo's bottom
    const y0 = -2;
    const y1 = 18;
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, 96, 1, true, Math.PI / 2, Math.PI);
    // turn the faces inward (rather than drawing back faces), so the focus pass, which draws front
    // faces only, sees the screen at its real distance
    const ix = g.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i);
      ix.setX(i, ix.getX(i + 2));
      ix.setX(i + 2, a);
    }
    const o = mesh(g, guests, scene, 0, (y0 + y1) / 2, cz);
    o.visible = false; // until the photo is in
    o.renderOrder = -1; // transparent, but behind everything: drawn before the light halos, never over them
    return { o, fit: (t: THREE.Texture) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = anisotropy;
      // the cylinder runs from +x round to -x, so the photo is turned around to read left to right from inside
      t.repeat.set(-1, (y1 - y0) / tall);
      t.offset.set(1, (y0 - bottom) / tall);
    } };
  })();
  {
    const lawn = mesh(new THREE.CircleGeometry(16, 64), M.floor, scene, 0, 0, 1.2);
    lawn.rotation.x = -Math.PI / 2;
    lawn.userData.noCast = true;
  }

  /* ---------- the set ---------- */
  const set = group(scene);
  {
    const rug = mesh(new THREE.CircleGeometry(RUG_OUT, 96), M.rug, set, 0, 0.004, 0.12);
    rug.rotation.x = -Math.PI / 2;
    rug.userData.noCast = true;
  }

  /** an armchair in champagne velvet on walnut legs, its seat front facing +z */
  const chair = (x: number, yaw: number) => {
    const g = group(set, x, 0, 0);
    g.rotation.y = yaw;
    // sized to the figures who sit in it (seatFigure): the cushion's top at 0.465, 0.5 deep, so their
    // thighs rest on it, their knees clear its front edge and their feet reach the rug
    for (const [lx, lz] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.21], [0.27, 0.21]]) {
      rod(new THREE.Vector3(lx * 1.08, 0, lz * 1.08), new THREE.Vector3(lx, 0.215, lz), 0.012, M.walnut, g, 0.02);
    }
    mesh(new RoundedBoxGeometry(0.7, 0.17, 0.6, 4, 0.05), M.velvet, g, 0, 0.285, -0.03);
    mesh(new RoundedBoxGeometry(0.56, 0.1, 0.5, 4, 0.045), M.velvet, g, 0, 0.415, 0.01);
    const back = mesh(new RoundedBoxGeometry(0.7, 0.62, 0.15, 4, 0.065), M.velvet, g, 0, 0.675, -0.27);
    back.rotation.x = -0.2;
    for (const s of [-1, 1]) mesh(new RoundedBoxGeometry(0.1, 0.22, 0.58, 4, 0.045), M.velvet, g, s * 0.32, 0.475, -0.03);
    blob(set, x, 0.02, 1.05, 1.0);
    return g;
  };

  /* ---------- the two mize ---------- */
  type Arm = { shoulder: THREE.Group; elbow: THREE.Group; hand: THREE.Group };
  /** the bones a loaded figure is animated by, each with its seated pose */
  type Rig = { mesh: THREE.SkinnedMesh; head: THREE.Bone; spine: THREE.Bone; chest: THREE.Bone; fore: [THREE.Bone, THREE.Bone]; rest: Map<THREE.Bone, THREE.Quaternion> };
  /** a figure built in code: only made when the loaded figures are not coming (see codeBodies) */
  type Body = { head: THREE.Group; spine: THREE.Group; chest: THREE.Object3D; arms: [Arm, Arm]; pelvis: THREE.Group };
  type Person = {
    led: THREE.Mesh;
    her: boolean;
    seat: THREE.Group;
    stand: THREE.Group;
    spray: THREE.Group;
    body?: Body;
    rig?: Rig;
  };

  /** where a chair's mic stand stands (seat space): beside the chair on the table side, so the stand
      never crosses its person from the cameras, mirrored for the two of them */
  const micFoot = (her: boolean) => new THREE.Vector3(her ? 0.5 : -0.5, 0, 0.02);
  /** a broadcast mic in a yoke on a boom stand, just below and in front of the mouth (seat space) */
  const micStand = (seat: THREE.Group, mouth: THREE.Vector3, her: boolean) => {
    const side = her ? 1 : -1;
    const base = micFoot(her);
    const micAt = mouth.clone().add(new THREE.Vector3(side * 0.06, -0.12, 0.17));
    const pivot = new THREE.Vector3(base.x, micAt.y + 0.14, base.z);
    const stand = group(seat);
    // a weighted round foot with a gold edge
    mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.02, 48), M.black, stand, base.x, 0.01, base.z);
    mesh(new THREE.CylinderGeometry(0.045, 0.11, 0.02, 48), M.black, stand, base.x, 0.03, base.z);
    mesh(new THREE.TorusGeometry(0.135, 0.003, 6, 64), M.gold, stand, base.x, 0.02, base.z).rotation.x = Math.PI / 2;
    // the pole: a thicker lower section, the height clutch, a slimmer upper section
    const clutch = new THREE.Vector3(base.x, pivot.y * 0.55, base.z);
    rod(base, clutch, 0.011, M.black, stand);
    rod(clutch, pivot, 0.0085, M.black, stand);
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.045, 20), M.black, stand, clutch.x, clutch.y, clutch.z);
    // the mic, turned to the mouth: its axis is the group's +z
    const mic = group(stand, micAt.x, micAt.y, micAt.z);
    seat.updateWorldMatrix(true, false);
    mic.lookAt(seat.localToWorld(mouth.clone())); // lookAt takes a world point
    const turned = (pts: [number, number][], m: THREE.Material) => {
      const o = lathe(pts, m, mic, 1, 1, 32);
      o.rotation.x = Math.PI / 2; // the lathe's height onto the mic's axis
      return o;
    };
    turned([[0, -0.1], [0.011, -0.1], [0.014, -0.096], [0.017, -0.085], [0.019, -0.04], [0.021, 0.01], [0.0225, 0.033], [0.0225, 0.036]], M.micBody);
    turned([[0.0225, 0.036], [0.0245, 0.042], [0.026, 0.055], [0.0262, 0.068], [0.0245, 0.08], [0.019, 0.089], [0.01, 0.094], [0, 0.0955]], M.grille);
    mesh(new THREE.TorusGeometry(0.0232, 0.0022, 8, 40), M.gold, mic, 0, 0, 0.036); // trim where the grille meets the body
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 16), M.black, mic, 0, 0, -0.106).rotation.x = Math.PI / 2; // the plug
    // the yoke: a half ring under the body, a knob each side
    const yoke = mesh(new THREE.TorusGeometry(0.031, 0.0035, 8, 24, Math.PI), M.black, mic, 0, 0, -0.012);
    yoke.rotation.z = Math.PI;
    for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 14), M.black, mic, s * 0.031, 0, -0.012).rotation.z = Math.PI / 2;
    const led = mesh(new THREE.SphereGeometry(0.004, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3a1a14 }), mic, 0, 0.019, -0.06);
    // the boom: straight through the pivot, from a counterweight behind it to the yoke
    const at = (v: THREE.Vector3) => v.applyQuaternion(mic.quaternion).add(micAt); // mic space to seat space
    const hang = at(new THREE.Vector3(0, -0.035, -0.012));
    const dir = hang.clone().sub(pivot).normalize();
    const back = pivot.clone().addScaledVector(dir, -0.2);
    rod(back, hang, 0.0065, M.black, stand);
    rod(back, back.clone().addScaledVector(dir, 0.06), 0.022, M.black, stand);
    mesh(new THREE.SphereGeometry(0.016, 16, 12), M.black, stand, pivot.x, pivot.y, pivot.z);
    const across = new THREE.Vector3().crossVectors(dir, up).normalize();
    const knobEnd = pivot.clone().addScaledVector(across, 0.035);
    rod(pivot, knobEnd, 0.006, M.black, stand);
    mesh(new THREE.SphereGeometry(0.009, 12, 10), M.gold, stand, knobEnd.x, knobEnd.y, knobEnd.z);
    // the cable: out of the plug, along under the boom, down the pole and away across the floor
    const off = across.clone().multiplyScalar(-0.026); // clear of the clutch (radius 0.016)
    const plug = at(new THREE.Vector3(0, 0, -0.115));
    const cable = new THREE.CatmullRomCurve3([
      plug,
      plug.clone().add(new THREE.Vector3(0, -0.035, 0)),
      plug.clone().lerp(pivot, 0.5).add(new THREE.Vector3(0, -0.03, 0)),
      pivot.clone().add(off).add(new THREE.Vector3(0, -0.07, 0)),
      clutch.clone().add(off),
      base.clone().add(off).setY(0.12),
      base.clone().add(off.clone().multiplyScalar(3)).setY(0.045),
      base.clone().addScaledVector(new THREE.Vector3(side, 0, -1).normalize(), 0.3).setY(0.007),
    ]);
    mesh(new THREE.TubeGeometry(cable, 90, 0.0028, 6), M.black, stand);
    return { stand, led };
  };

  /** an arm hanging from its shoulder: tapered upper arm and forearm, a wrist, a hand with fingers */
  const arm = (parent: THREE.Object3D, x: number, y: number, sleeve: THREE.Material, skin: THREE.Material, slim: number): Arm => {
    const shoulder = group(parent, x, y, 0);
    mesh(new THREE.SphereGeometry(0.047 * slim, 20, 16), sleeve, shoulder);
    mesh(new THREE.CylinderGeometry(0.047 * slim, 0.039 * slim, 0.27, 20), sleeve, shoulder, 0, -0.14, 0);
    const elbow = group(shoulder, 0, -0.28, 0);
    mesh(new THREE.SphereGeometry(0.039 * slim, 18, 14), sleeve, elbow);
    mesh(new THREE.CylinderGeometry(0.037 * slim, 0.032 * slim, 0.2, 20), sleeve, elbow, 0, -0.1, 0);
    mesh(new THREE.CylinderGeometry(0.034 * slim, 0.033 * slim, 0.03, 20, 1, true), M.shirt, elbow, 0, -0.205, 0);
    mesh(new THREE.CylinderGeometry(0.021 * slim, 0.024 * slim, 0.05, 14), skin, elbow, 0, -0.23, 0);
    const hand = group(elbow, 0, -0.25, 0);
    const side = x > 0 ? -1 : 1; // the thumb on the side towards the body's middle
    const palm = mesh(new THREE.SphereGeometry(1, 20, 14), skin, hand, 0, -0.034, 0.002);
    palm.scale.set(0.03 * slim, 0.041, 0.013);
    [0.029, 0.034, 0.032, 0.026].forEach((len, f) => {
      const k = group(hand, (f - 1.5) * 0.0132 * slim * side, -0.068, 0.003);
      k.rotation.x = 0.5 + f * 0.1;
      mesh(new THREE.CapsuleGeometry(0.0064, len, 4, 10), skin, k, 0, -len / 2, 0);
    });
    const thumb = group(hand, 0.025 * slim * side, -0.028, 0.01);
    thumb.rotation.set(0.5, 0, 0.6 * side);
    mesh(new THREE.CapsuleGeometry(0.0076, 0.025, 4, 10), skin, thumb, 0, -0.016, 0);
    return { shoulder, elbow, hand };
  };

  /* ----- sculpting with distance fields: shapes blended smoothly, then turned into a mesh once ----- */
  const smin = (a: number, b: number, k: number) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
  const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const ux = px / rx, uy = py / ry, uz = pz / rz;
    const k1 = Math.sqrt(ux * ux + uy * uy + uz * uz);
    return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
  /** a capsule from a to b whose radius goes from ra to rb */
  const cone = (x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number) => {
    const px = x - ax, py = y - ay, pz = z - az;
    const qx = bx - ax, qy = by - ay, qz = bz - az;
    const h = clamp01((px * qx + py * qy + pz * qz) / (qx * qx + qy * qy + qz * qz));
    const dx = px - qx * h, dy = py - qy * h, dz = pz - qz * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - lerp(ra, rb, h);
  };
  type Field = (x: number, y: number, z: number) => number;
  /** the surface of a distance field inside the cube centre ± half: positions, normals, and crease shading */
  const sculpt = (sdf: Field, cx: number, cy: number, cz: number, half: number, res: number) => {
    const mc = new MarchingCubes(res, M.black, false, false, 80000); // triangles; a head needs about 40 000
    mc.isolation = 0;
    const f = mc.field;
    const step = (2 * half) / res;
    const B = 4;
    const far = step * (B * 0.9 + 2.5);
    const at = (n: number, c: number) => c + (n - res / 2) * step;
    // only cells near the surface are measured exactly; far blocks get one value
    for (let bz = 0; bz < res; bz += B)
      for (let by = 0; by < res; by += B)
        for (let bx = 0; bx < res; bx += B) {
          const d0 = sdf(at(bx + B / 2, cx), at(by + B / 2, cy), at(bz + B / 2, cz));
          const exact = Math.abs(d0) <= far;
          for (let z = bz; z < Math.min(res, bz + B); z++)
            for (let y = by; y < Math.min(res, by + B); y++)
              for (let x = bx; x < Math.min(res, bx + B); x++)
                f[x + y * res + z * res * res] = exact ? -sdf(at(x, cx), at(y, cy), at(z, cz)) : -d0;
        }
    mc.update();
    const n = mc.count;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n * 3; i += 3) {
      pos[i] = cx + mc.positionArray[i] * half;
      pos[i + 1] = cy + mc.positionArray[i + 1] * half;
      pos[i + 2] = cz + mc.positionArray[i + 2] * half;
      v.set(mc.normalArray[i], mc.normalArray[i + 1], mc.normalArray[i + 2]).normalize();
      nor[i] = v.x;
      nor[i + 1] = v.y;
      nor[i + 2] = v.z;
    }
    mc.geometry.dispose();
    const raw = new THREE.BufferGeometry();
    raw.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    raw.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    // marching cubes writes each vertex once per triangle (about six times): share them
    const g = mergeVertices(raw, 1e-5);
    raw.dispose();
    const P = g.attributes.position as THREE.BufferAttribute;
    const N = g.attributes.normal as THREE.BufferAttribute;
    const shade = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      // crease shading: how much of the space just outside the surface is filled by the surface itself
      let occ = 0;
      for (let k = 1; k <= 3; k++) {
        const h = 0.06 * k;
        occ += (h - sdf(x + nx * h, y + ny * h, z + nz * h)) / 2 ** k;
      }
      shade[i] = clamp01(1 - occ * 2.2);
    }
    return { g, shade };
  };

  /* A head and neck in the head's own units (1 = 0.105 m), facing +z: skull, the face mass, jaw,
     chin, cheekbones, brow, eye sockets, nose, lips and ears, blended into one surface. */
  const SMILE = 0.06;
  const headField = (her: boolean): Field => {
    const W = her ? 0.95 : 1;
    return (x, y, z) => {
      const ax = Math.abs(x);
      let d = ell(x, y, z, 0, 0.15, -0.12, 0.78 * W, 0.9, 0.92);
      d = smin(d, her ? ell(x, y, z, 0, -0.25, 0.2, 0.5, 0.55, 0.6) : ell(x, y, z, 0, -0.28, 0.2, 0.6, 0.58, 0.6), 0.3);
      const jx = her ? 0.4 : 0.46;
      const jr = her ? 0.085 : 0.11;
      const jk = her ? 0.24 : 0.16; // her jaw blends softer
      d = smin(d, cone(ax, y, z, 0.08, her ? -0.76 : -0.84, her ? 0.46 : 0.5, jx, -0.56, -0.16, jr, jr * 0.9), jk);
      d = smin(d, cone(ax, y, z, jx, -0.56, -0.16, 0.6, -0.12, -0.16, jr * 0.9, jr * 0.8), jk);
      d = smin(d, her ? ell(x, y, z, 0, -0.71, 0.53, 0.16, 0.12, 0.17) : ell(x, y, z, 0, -0.78, 0.58, 0.22, 0.14, 0.19), jk);
      d = smin(d, ell(ax, y, z, 0.4, her ? 0.01 : -0.03, 0.42, 0.22, 0.13, 0.2), 0.16);
      d = smin(d, ell(ax, y, z, 0.29, -0.19, 0.56, 0.13, 0.1, 0.12), 0.1); // smiling cheeks
      d = smin(d, cone(ax, y, z, 0, 0.25, 0.62, 0.36, 0.24, 0.5, her ? 0.07 : 0.1, 0.055), 0.14);
      d = smax(d, -ell(ax, y, z, 0.27, 0.06, 0.8, 0.17, 0.115, 0.15), 0.07);
      let nose = cone(x, y, z, 0, 0.14, 0.7, 0, -0.16, 0.94, 0.042, 0.056);
      nose = smin(nose, ell(x, y, z, 0, -0.19, 0.92, 0.085, 0.07, 0.08), 0.05);
      nose = smin(nose, ell(ax, y, z, 0.085, -0.22, 0.8, 0.065, 0.058, 0.072), 0.04);
      d = smin(d, nose, 0.06);
      d = smax(d, -ell(ax, y, z, 0.055, -0.262, 0.87, 0.025, 0.018, 0.04), 0.02);
      d = smin(d, her ? ell(x, y, z, 0, -0.37, 0.52, 0.26, 0.16, 0.17) : ell(x, y, z, 0, -0.38, 0.58, 0.3, 0.19, 0.21), 0.14);
      // the mouth curves up at the corners: a smile, parted a little over the teeth
      const ys = y - SMILE * (x / 0.2) ** 2;
      const lips = smin(
        ell(x, ys, z, 0, -0.325, her ? 0.745 : 0.8, her ? 0.22 : 0.2, her ? 0.05 : 0.045, her ? 0.07 : 0.075),
        ell(x, ys, z, 0, -0.44, her ? 0.735 : 0.79, her ? 0.2 : 0.17, her ? 0.058 : 0.052, her ? 0.07 : 0.075),
        0.03,
      );
      d = smin(d, lips, 0.04);
      d = smax(d, -ell(x, ys, z, 0, -0.382, her ? 0.81 : 0.87, her ? 0.21 : 0.19, 0.024, 0.1), 0.014);
      // the jawline: the lower face trimmed to a clean V from each jaw angle to the chin (seen from
      // the front), and a clean underside from the chin back towards the neck (seen from the side)
      const [Ax, Ay, Bx, By] = her ? [0.41, -0.5, 0.1, -0.84] : [0.47, -0.52, 0.15, -0.9];
      const vl = Math.sqrt((Ay - By) ** 2 + (Bx - Ax) ** 2);
      const vPlane = ((ax - Ax) * (Ay - By) + (y - Ay) * (Bx - Ax)) / vl;
      const ck = her ? 0.13 : 0.09;
      d = smax(d, Math.min(vPlane, -(y + 0.22)), ck); // cut away: outside the V and below the cheeks
      const [Py, Pz, Qy, Qz] = her ? [-0.84, 0.5, -0.58, -0.2] : [-0.9, 0.52, -0.6, -0.2];
      const ul = Math.sqrt((Qz - Pz) ** 2 + (Qy - Py) ** 2);
      const uPlane = ((y - Py) * (Qz - Pz) - (z - Pz) * (Qy - Py)) / ul;
      d = smax(d, Math.min(uPlane, z + 0.25), ck); // cut away: under the line, in front of the neck
      let ear = ell(ax, y, z, 0.76, 0, -0.1, 0.075, 0.18, 0.12);
      ear = smax(ear, -ell(ax, y, z, 0.82, 0, -0.08, 0.04, 0.12, 0.08), 0.03);
      d = smin(d, ear, 0.05);
      d = smin(d, cone(x, y, z, 0, -0.4, -0.3, 0, -2.1, -0.04, her ? 0.39 : 0.5, her ? 0.43 : 0.54), 0.1);
      if (!her) d = smin(d, ell(x, y, z, 0, -1.25, 0.3, 0.1, 0.13, 0.1), 0.08);
      return d;
    };
  };
  /** 0 on and right round the ears, rising to 1 a little away from them */
  const earClear = (x: number, y: number, z: number) => {
    const q = Math.sqrt(((Math.abs(x) - 0.76) / 0.2) ** 2 + ((y + 0.02) / 0.27) ** 2 + ((z + 0.1) / 0.2) ** 2);
    return smooth((q - 1) / 0.35);
  };
  /** where hair grows: 1 inside the hairline, fading to 0 across it */
  const hairW = (x: number, y: number, z: number, her: boolean) => {
    const th = Math.abs(Math.atan2(x, z)); // 0 = the front, π = the back
    const line = th < 1.2 ? (her ? 0.56 : 0.52) - 0.25 * (th / 1.2) ** 2 : 0.27 - 0.72 * smooth((th - 1.2) / (Math.PI - 1.2));
    let w = smooth((y - line) / 0.12 + 0.5);
    w *= earClear(x, y, z);
    return w;
  };
  /** his trimmed beard: jaw, chin, upper lip and sideburns, the mouth left clear */
  const beardW = (x: number, y: number, z: number) => {
    const ax = Math.abs(x);
    if (z < -0.36) return 0;
    const cheek = lerp(-0.56, -0.3, smooth((ax - 0.18) / 0.42)) + 0.62 * smooth((ax - 0.6) / 0.1); // sideburns meet the hairline
    let w = smooth((cheek - y) / 0.12 + 0.5) * smooth((y + 1.0) / 0.12) * smooth((z + 0.18) / 0.16); // stops at the jaw, not down the neck
    const lip = (x / 0.23) ** 2 + ((y - SMILE * (x / 0.2) ** 2 + 0.39) / 0.1) ** 2;
    if (z > 0.55) w *= smooth((lip - 1) / 0.25);
    w *= earClear(x, y, z);
    if (ax < 0.24 && y < -0.255 && y > -0.31 && z > 0.6) w = Math.max(w, smooth((0.24 - ax) / 0.05));
    return w;
  };
  const headGeo = (her: boolean) => {
    // painted hair: the hair's own colour, as a multiple of the skin colour the material carries
    const hc = new THREE.Color(HAIR);
    const sc = new THREE.Color(her ? SKIN_HER : SKIN_HIM);
    const HAIR_TINT = [hc.r / sc.r, hc.g / sc.g, hc.b / sc.b].map((v) => Math.min(1, v));
    const sdf = headField(her);
    const { g, shade } = sculpt(sdf, 0, -0.5, 0, 1.65, 104);
    const a = g.attributes.position as THREE.BufferAttribute;
    const bump = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.exp(-(((x - cx) / rx) ** 2) - (((y - cy) / ry) ** 2));
    const col = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i);
      const y = a.getY(i);
      const z = a.getZ(i);
      const ax = Math.abs(x);
      const o = shade[i];
      // the crease shading, warmer in the shadows as skin is; then lips, eye hollows, cheeks
      let c = [0.55 + 0.45 * o, 0.48 + 0.52 * o, 0.46 + 0.54 * o];
      if (z > 0.45) {
        const ys = y - SMILE * (x / 0.2) ** 2;
        const lip = bump(x, ys, 0, -0.325, 0.2, 0.05) + bump(x, ys, 0, -0.44, 0.18, 0.06);
        const sock = bump(ax, y, 0.27, 0.07, 0.15, 0.1);
        const cheek = bump(ax, y, 0.4, -0.12, 0.16, 0.12);
        c = [c[0] * (1 - 0.12 * lip - 0.12 * sock + 0.03 * cheek), c[1] * (1 - 0.32 * lip - 0.15 * sock - 0.02 * cheek), c[2] * (1 - 0.26 * lip - 0.13 * sock - 0.04 * cheek)];
      }
      if (y < -1) {
        const t = clamp01((-y - 1) / 0.6);
        c = c.map((v) => v * (1 - 0.07 * t));
      }
      const hw = hairW(x, y, z, her);
      const bw = her ? 0 : beardW(x, y, z);
      const full = Math.max(smooth((-0.56 - y) / 0.08) * smooth((0.24 - ax) / 0.06), y > -0.32 ? 1 : 0); // chin, moustache
      const dark = clamp01(Math.max(hw * 1.8, bw * (0.55 + 0.3 * full)));
      c = c.map((v, k) => lerp(v, HAIR_TINT[k] * (0.6 + 0.4 * o), dark));
      col.set(c, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return { g, sdf };
  };

  /* A head facing +z, its base at the origin. Inside it, `u` is the head's own scale (1 = 0.105 m),
     the space the sculpt is built in, so eyes, brows and hair can be placed on its surface. */
  const headOf = (parent: THREE.Object3D, skin: THREE.Material, face: THREE.Material, her: boolean) => {
    const h = group(parent, 0, 0.6, 0);
    const { g: geo, sdf } = headGeo(her);
    const u = group(h, 0, 0.125, 0);
    u.scale.setScalar(0.105);
    mesh(geo, face, u);
    /** the point on the surface seen from the skull's centre in direction d */
    const C = new THREE.Vector3(0, 0.15, -0.12);
    const onSurface = (d: THREE.Vector3) => {
      let lo = 0;
      let hi = 2;
      for (let k = 0; k < 22; k++) {
        const m = (lo + hi) / 2;
        const q = C.clone().addScaledVector(d, m);
        if (sdf(q.x, q.y, q.z) < 0) lo = m;
        else hi = m;
      }
      return C.clone().addScaledVector(d, lo);
    };
    const normalAt = (q: THREE.Vector3) => {
      const e = 0.01;
      return new THREE.Vector3(
        sdf(q.x + e, q.y, q.z) - sdf(q.x - e, q.y, q.z),
        sdf(q.x, q.y + e, q.z) - sdf(q.x, q.y - e, q.z),
        sdf(q.x, q.y, q.z + e) - sdf(q.x, q.y, q.z - e),
      ).normalize();
    };
    /** how far forward the face surface is at (x, y) */
    const surf = (x: number, y: number) => {
      let lo = -0.5;
      let hi = 1.6;
      for (let k = 0; k < 22; k++) {
        const m = (lo + hi) / 2;
        if (sdf(x, y, m) < 0) lo = m;
        else hi = m;
      }
      return lo;
    };
    const teeth = mesh(new THREE.SphereGeometry(1, 28, 12), M.teeth, u, 0, -0.38, her ? 0.7 : 0.76);
    teeth.scale.set(her ? 0.16 : 0.15, 0.02, 0.06);
    for (const s of [-1, 1]) {
      // the eye: white, a glossy brown iris, relaxed upper and lower lids, a line of lashes
      const ex = s * 0.27;
      const ey = 0.065;
      const e = group(u, ex, ey, surf(ex, ey) - 0.1);
      e.scale.x = 1.18;
      mesh(new THREE.SphereGeometry(0.12, 24, 18), M.eyeWhite, e);
      mesh(new THREE.SphereGeometry(0.05, 20, 14), M.iris, e, 0, 0, 0.085);
      mesh(new THREE.SphereGeometry(0.024, 14, 10), M.pupil, e, 0, 0, 0.11);
      const LID = Math.PI * 0.37;
      const lid = mesh(new THREE.SphereGeometry(0.131, 28, 12, 0, Math.PI * 2, 0, LID), skin, e);
      lid.rotation.x = 0.05;
      const low = mesh(new THREE.SphereGeometry(0.125, 28, 8, 0, Math.PI * 2, Math.PI * 0.78, Math.PI * 0.22), skin, e);
      low.rotation.x = -0.1;
      const lash: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const ph = -1.15 + (2.3 * k) / 8;
        lash.push(new THREE.Vector3(0.134 * Math.sin(LID) * Math.sin(ph), 0.134 * Math.cos(LID), 0.134 * Math.sin(LID) * Math.cos(ph)).applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.05));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lash), 24, her ? 0.012 : 0.008, 6), M.brow, e);
      // the brow, following the surface above the eye
      const brow = [0.1, 0.22, 0.34, 0.45].map((bx, k) => new THREE.Vector3(s * bx, [0.215, 0.24, 0.236, 0.205][k], 0));
      brow.forEach((q) => (q.z = surf(q.x, q.y) + 0.01));
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(brow), 16, her ? 0.015 : 0.02, 6), M.brow, u);
    }
    if (her) {
      // cornrows laid on the scalp, from the hairline back to a braided bun with a gold band
      for (let k = -6; k <= 6; k++) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 20; i++) {
          const t = i / 20;
          const pp = -1.25 + t * 2.1;
          const d = new THREE.Vector3(k * 0.13 * (1 - 0.7 * smooth(t)), Math.cos(pp), -Math.sin(pp)).normalize();
          const q = onSurface(d);
          if (hairW(q.x, q.y, q.z, true) < 0.5) continue;
          pts.push(q.addScaledVector(normalAt(q), 0.03));
        }
        if (pts.length > 2) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.042, 8), M.braid, u);
      }
      const bun = onSurface(new THREE.Vector3(0, 0.62, -0.78).normalize());
      const back = normalAt(bun);
      const b = group(u, bun.x, bun.y, bun.z);
      b.lookAt(u.localToWorld(bun.clone().add(back)));
      mesh(new THREE.SphereGeometry(0.4, 28, 20), M.braid, b, 0, 0, 0.22);
      for (const [r, out] of [[0.4, 0.2], [0.27, 0.42]]) mesh(new THREE.TorusGeometry(r, 0.1, 10, 36), M.braid, b, 0, 0, out);
      mesh(new THREE.TorusGeometry(0.41, 0.05, 10, 40), M.gold, b, 0, 0, 0.08);
      // small gold drop earrings
      for (const s of [-1, 1]) {
        mesh(new THREE.SphereGeometry(0.045, 12, 10), M.gold, u, s * 0.79, -0.25, -0.08);
        mesh(new THREE.SphereGeometry(0.065, 12, 10), M.gold, u, s * 0.79, -0.37, -0.08);
      }
    }
    return h;
  };

  /** wider, sloping shoulders on a lathe-turned torso (normals kept, so the front seam stays smooth) */
  const shoulders = (g: THREE.BufferGeometry, her: boolean) => {
    const a = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i);
      let y = a.getY(i);
      x *= 1 + (her ? 0.1 : 0.16) * Math.exp(-(((y - (her ? 0.46 : 0.49)) / 0.07) ** 2));
      if (y > 0.44) y -= (her ? 0.035 : 0.045) * Math.min(1, (x / 0.17) ** 2) * smooth((y - 0.44) / 0.1);
      a.setXY(i, x, y);
    }
  };

  /** one of the mize, built in code and seated in a chair (in the chair's own space) */
  const codeBody = (seat: THREE.Group, her: boolean): Body => {
    const skin = her ? M.skinHer : M.skinHim;
    const pelvis = group(seat, 0, 0.475, -0.08); // on the cushion (its top at 0.465)
    const spine = group(pelvis);
    spine.rotation.x = -0.15;
    const top = M.jacket;
    const chest = her
      ? lathe([[0.0, -0.05], [0.16, -0.04], [0.172, 0.04], [0.148, 0.16], [0.124, 0.24], [0.142, 0.33], [0.152, 0.4], [0.148, 0.47], [0.118, 0.52], [0.058, 0.555], [0.0, 0.56]], top, spine, 1.12, 0.68)
      : lathe([[0.0, -0.05], [0.165, -0.04], [0.17, 0.05], [0.158, 0.18], [0.166, 0.3], [0.18, 0.4], [0.176, 0.48], [0.14, 0.54], [0.064, 0.58], [0.0, 0.585]], top, spine, 1.22, 0.66);
    shoulders((chest as THREE.Mesh).geometry, her);
    const head = headOf(spine, skin, her ? M.faceHer : M.faceHim, her);
    head.position.y = her ? 0.55 : 0.58;
    const sx = her ? 0.176 : 0.212;
    const sy = her ? 0.47 : 0.5;
    const arms: [Arm, Arm] = [arm(spine, -sx, sy, M.suit, skin, her ? 0.92 : 1.08), arm(spine, sx, sy, M.suit, skin, her ? 0.92 : 1.08)];

    const cy = her ? 0.536 : 0.562;
    const collar = mesh(new THREE.CylinderGeometry(her ? 0.046 : 0.06, her ? 0.054 : 0.068, 0.04, 28, 1, true, 0.42, Math.PI * 2 - 0.84), M.shirt, spine, 0, cy, -0.004);
    collar.rotation.x = 0.18;
    if (!her) {
      const bow = group(spine, 0, cy - 0.016, 0.1);
      bow.rotation.x = 0.18;
      for (const s of [-1, 1]) {
        const wing = mesh(new THREE.ConeGeometry(0.016, 0.045, 4), M.suit, bow, s * 0.022, 0, 0);
        wing.rotation.z = s * Math.PI / 2;
        wing.scale.z = 0.4;
      }
      mesh(new THREE.BoxGeometry(0.014, 0.016, 0.01), M.suit, bow);
    }

    if (her) {
      // a fine gold chain with an Ethiopian cross
      const chain = [[-0.05, 0.545, 0.05], [-0.062, 0.5, 0.092], [-0.032, 0.455, 0.107], [0, 0.44, 0.112], [0.032, 0.455, 0.107], [0.062, 0.5, 0.092], [0.05, 0.545, 0.05]];
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chain.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 48, 0.0016, 5), M.gold, spine);
      const cross = group(spine, 0, 0.418, 0.114);
      cross.rotation.x = -0.1;
      mesh(new THREE.BoxGeometry(0.006, 0.034, 0.003), M.gold, cross);
      mesh(new THREE.BoxGeometry(0.024, 0.006, 0.003), M.gold, cross, 0, 0.004, 0);
      for (const [cx, cy] of [[0, 0.019], [0, -0.016], [0.013, 0.004], [-0.013, 0.004]]) {
        const d = mesh(new THREE.BoxGeometry(0.0075, 0.0075, 0.003), M.gold, cross, cx, cy, 0);
        d.rotation.z = Math.PI / 4;
      }
      // a long black skirt, falling over her knees to the floor
      drapeAlong(
        [[0.03, -0.05], [0.05, 0.16], [0.03, 0.36], [-0.04, 0.47], [-0.2, 0.52], [-0.4, 0.55], [-0.49, 0.6]],
        [0.19, 0.2, 0.205, 0.215, 0.235, 0.27, 0.31],
        [0.15, 0.105, 0.09, 0.095, 0.11, 0.15, 0.2],
        9,
        M.suit,
        pelvis,
      );
      for (const s of [-1, 1]) {
        const toe = mesh(new THREE.SphereGeometry(1, 16, 10), M.shoe, pelvis, s * 0.07, -0.485, 0.66);
        toe.scale.set(0.035, 0.022, 0.06);
      }
    } else {
      // trousers, shoes, then the front of the jacket falling onto his lap
      for (const s of [-1, 1]) {
        const thigh = group(pelvis, s * 0.1, 0, 0.01);
        thigh.rotation.set(-Math.PI / 2 + 0.06, 0, s * 0.06);
        mesh(new THREE.CapsuleGeometry(0.07, 0.34, 6, 16), M.suit, thigh, 0, -0.2, 0);
        const knee = group(thigh, 0, -0.43, 0);
        knee.rotation.x = Math.PI / 2 - 0.12;
        mesh(new THREE.CapsuleGeometry(0.054, 0.36, 6, 16), M.suit, knee, 0, -0.21, 0);
        const shoe = mesh(new THREE.SphereGeometry(1, 20, 14), M.shoe, knee, 0, -0.43, 0.05);
        shoe.scale.set(0.05, 0.04, 0.12);
        shoe.rotation.x = -0.12;
      }
      drapeAlong([[0.03, -0.05], [0.05, 0.08], [0.04, 0.16]], [0.2, 0.21, 0.215], [0.15, 0.12, 0.1], 5, M.suit, pelvis);
    }

    return { head, spine, chest, arms, pelvis };
  };
  /** a blush rose with two leaves (a boutonniere or a corsage), facing +z in the seat's space */
  const roseSpray = (seat: THREE.Object3D) => {
    const g = group(seat);
    g.rotation.set(-0.35, 0, -0.25);
    const bud = mesh(new THREE.IcosahedronGeometry(0.014, 1), M.rose, g, 0, 0.004, 0.006);
    bud.scale.set(1, 0.9, 0.8);
    for (const sx of [-1, 1]) {
      const leaf = mesh(new THREE.SphereGeometry(0.012, 10, 6), M.leaf, g, sx * 0.012, -0.012, -0.002);
      leaf.scale.set(0.5, 1, 0.22);
      leaf.rotation.z = sx * 0.6;
    }
    return g;
  };
  /** a chair's mic, ready for whichever figure sits there */
  const place = (seat: THREE.Group, her: boolean): Person => {
    const { stand, led } = micStand(seat, new THREE.Vector3(0, 1.18, -0.07), her);
    const foot = micFoot(her);
    blob(seat, foot.x, foot.z, 0.4); // under the mic stand's foot
    // the lapel rose, made now so it is warmed with the scene (compile takes hidden objects too);
    // shown, sized and placed once a loaded figure sits here
    const spray = roseSpray(seat);
    spray.visible = false;
    return { led, her, seat, stand, spray };
  };

  const herSeat = chair(-0.86, 0.96);
  const himSeat = chair(0.86, -0.96);
  scene.updateMatrixWorld(true);
  const her = place(herSeat, true);
  const him = place(himSeat, false);
  const people = [her, him];

  await step();
  /* ---------- the coffee ceremony on the table between them ---------- */
  {
    const t = group(set, 0, 0, 0.42);
    mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 64), M.marble, t, 0, 0.44, 0);
    mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.42, 32, 1, true), M.brass, t, 0, 0.21, 0);
    mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.02, 48), M.brass, t, 0, 0.01, 0);
    blob(set, 0, 0.42, 0.75);
    // the jebena: round clay belly, long neck, a spout and a handle
    const j = group(t, -0.07, 0.455, -0.02);
    mesh(new THREE.TorusGeometry(0.06, 0.012, 10, 32), M.straw, j, 0, 0.006, 0).rotation.x = Math.PI / 2;
    lathe([[0.0, 0.0], [0.03, 0.002], [0.062, 0.035], [0.068, 0.065], [0.052, 0.1], [0.022, 0.13], [0.017, 0.2], [0.018, 0.25], [0.026, 0.268], [0.02, 0.27]], M.clay, j, 1, 1, 36);
    rod(new THREE.Vector3(0.045, 0.075, 0), new THREE.Vector3(0.11, 0.15, 0), 0.012, M.clay, j, 0.007);
    const handle = mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 20, Math.PI * 1.1), M.clay, j, -0.035, 0.14, 0);
    handle.rotation.z = Math.PI * 0.55;
    // small cups (sini) on a tray
    const tray = group(t, 0.1, 0.455, 0.06);
    mesh(new RoundedBoxGeometry(0.2, 0.014, 0.14, 2, 0.006), M.walnut, tray, 0, 0.007, 0);
    for (let i = 0; i < 6; i++) {
      const c = mesh(new THREE.CylinderGeometry(0.017, 0.012, 0.03, 20), M.china, tray, -0.06 + (i % 3) * 0.06, 0.03, i < 3 ? -0.035 : 0.035);
      mesh(new THREE.TorusGeometry(0.017, 0.0018, 6, 20), M.gold, c, 0, 0.015, 0).rotation.x = Math.PI / 2;
    }
    // a few roses in a little vase
    const v = group(t, 0.12, 0.455, -0.12);
    lathe([[0, 0], [0.025, 0.002], [0.03, 0.04], [0.016, 0.09], [0.02, 0.1]], M.china, v, 1, 1, 24);
    for (let i = 0; i < 5; i++) mesh(new THREE.IcosahedronGeometry(0.022, 1), M.rose, v, (rnd() - 0.5) * 0.06, 0.12 + rnd() * 0.04, (rnd() - 0.5) * 0.06);
  }

  /* ---------- the mesob beside her chair ---------- */
  {
    const g = group(set, -1.62, 0, 0.62);
    lathe([[0.0, 0.0], [0.14, 0.0], [0.15, 0.08], [0.09, 0.2], [0.1, 0.3], [0.24, 0.42], [0.25, 0.46], [0.22, 0.52], [0.12, 0.66], [0.04, 0.8], [0.0, 0.84]], M.mesob, g, 1, 1, 48);
    mesh(new THREE.SphereGeometry(0.03, 16, 12), M.mesob, g, 0, 0.85, 0);
    blob(set, -1.62, 0.62, 0.7);
  }

  /* ---------- ketema and rose petals on the floor ----------
     Fresh cut grass (ketema) strewn round the coffee ceremony and the mesob, as at an Ethiopian
     celebration, with petals over it. Two instanced meshes (one draw each); a weak device gets half.
     Kept off the chairs, the feet and the mic stands. */
  {
    const r3 = seeded(101);
    const lots = q.physical ? 1 : 0.5;
    const keepOff: [number, number, number][] = []; // x, z, radius in the set's space
    const v3 = new THREE.Vector3();
    for (const [seat, isHer] of [[herSeat, true], [himSeat, false]] as const) {
      const foot = micFoot(isHer);
      for (const [lx, lz, r] of [[0, -0.02, 0.44], [0, 0.5, 0.26], [foot.x, foot.z, 0.17]] as [number, number, number][]) {
        v3.set(lx, 0, lz).applyEuler(seat.rotation).add(seat.position);
        keepOff.push([v3.x, v3.z, r]);
      }
    }
    keepOff.push([0, 0.42, 0.2]); // the table's foot
    const spot = (cx: number, cz: number, r0: number, r1: number): [number, number] => {
      let x = cx;
      let z = cz;
      for (let tries = 0; tries < 12; tries++) {
        const a = r3() * Math.PI * 2;
        const rr = Math.sqrt(r0 * r0 + r3() * (r1 * r1 - r0 * r0));
        x = cx + Math.cos(a) * rr;
        z = cz + Math.sin(a) * rr;
        if (keepOff.every(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 > kr * kr)) break;
      }
      return [x, z];
    };
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const eu = new THREE.Euler();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();

    // a blade: long, narrow, pointed, lying on the floor in a low arch
    const blade = new THREE.BufferGeometry();
    {
      const segs = 6;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const half = 0.0065 * (1 - f * 0.85);
        const y = 0.008 + Math.sin(Math.PI * f) * 0.01;
        pos.push(-half, y, f * 0.13, half, y, f * 0.13);
        if (i < segs) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      blade.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      blade.setIndex(idx);
      blade.computeVertexNormals();
    }
    const GREENS = [0x4f7a2e, 0x5d8a35, 0x46702a, 0x6b9440];
    const nBlades = Math.round(480 * lots);
    const grass = new THREE.InstancedMesh(blade, M.ketema, nBlades);
    const clear = (x: number, z: number) => keepOff.every(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 > kr * kr);
    for (let i = 0; i < nBlades; i++) {
      // the root is placed clear of the furniture; the blade is then turned until its tip is clear too
      // (a blade that can't be is left out: scaled to nothing)
      const [x, z] = i % 4 === 3 ? spot(-1.62, 0.62, 0.24, 0.5) : spot(0, 0.42, 0.26, 0.62);
      const len = 0.13 * (0.7 + r3() * 0.6);
      let yaw = r3() * Math.PI * 2;
      let ok = false;
      for (let k = 0; k < 8 && !(ok = clear(x + Math.sin(yaw) * len, z + Math.cos(yaw) * len)); k++) yaw += Math.PI / 4;
      eu.set((r3() - 0.5) * 0.04, yaw, (r3() - 0.5) * 0.2);
      if (ok && clear(x, z)) sc.set(1, 1, len / 0.13);
      else sc.setScalar(0);
      grass.setMatrixAt(i, m4.compose(v3.set(x, 0, z), qt.setFromEuler(eu), sc));
      grass.setColorAt(i, col.setHex(GREENS[Math.floor(r3() * GREENS.length)]).multiplyScalar(0.85 + r3() * 0.3));
    }
    grass.userData.noCast = true;
    set.add(grass);

    // a petal: a small oval, cupped
    const petal = new THREE.CircleGeometry(0.021, 12);
    petal.rotateX(-Math.PI / 2);
    {
      const p = petal.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i) * 0.72;
        p.setZ(i, z);
        p.setY(i, 0.004 * ((x * x + z * z) / (0.021 * 0.021)));
      }
      petal.computeVertexNormals();
    }
    const PETALS = [0xe7b3ac, 0xf5ede6, 0xd39a94, 0xf0cfc8];
    const nPetals = Math.round(240 * lots);
    const petals = new THREE.InstancedMesh(petal, M.petal, nPetals);
    for (let i = 0; i < nPetals; i++) {
      const [x, z] = i % 5 === 4 ? spot(-1.62, 0.62, 0.22, 0.5) : spot(0, 0.42, 0.26, 0.95);
      eu.set((r3() - 0.5) * 0.5, r3() * Math.PI * 2, (r3() - 0.5) * 0.5);
      sc.setScalar(0.8 + r3() * 0.45);
      petals.setMatrixAt(i, m4.compose(v3.set(x, 0.008 + r3() * 0.01, z), qt.setFromEuler(eu), sc));
      petals.setColorAt(i, col.setHex(PETALS[Math.floor(r3() * PETALS.length)]));
    }
    petals.userData.noCast = true;
    set.add(petals);
  }

  await step();
  /* ---------- the wedding backdrop ---------- */
  const lights: THREE.Mesh[] = [];
  {
    const z = -1.75;
    const b = group(scene, 0, 0, z);
    // gold frame
    for (const s of [-1, 1]) {
      rod(new THREE.Vector3(s * 1.85, 0, 0), new THREE.Vector3(s * 1.85, 2.7, 0), 0.02, M.gold, b);
      mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.03, 32), M.gold, b, s * 1.85, 0.015, 0);
    }
    rod(new THREE.Vector3(-1.85, 2.7, 0), new THREE.Vector3(1.85, 2.7, 0), 0.016, M.gold, b);
    // four drapes in soft folds
    for (let i = 0; i < 4; i++) {
      const w = 0.92;
      const g = new THREE.PlaneGeometry(w, 2.6, 48, 1);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getX(k) / w) * Math.PI * 6 + i) * 0.035);
      g.computeVertexNormals();
      mesh(g, M.drape, b, -1.38 + i * 0.92, 1.4, -0.06 - (i % 2) * 0.02);
    }
    // gold swags along the top
    for (const [x0, x1] of [[-1.85, 0], [0, 1.85]]) {
      const pts = [0, 0.25, 0.5, 0.75, 1].map((f) => new THREE.Vector3(lerp(x0, x1, f), 2.66 - Math.sin(f * Math.PI) * 0.28, 0.05));
      band(pts, 0.16, () => new THREE.Vector3(0, 0.2, 1).normalize(), std({ color: 0xe4c98f, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }), b);
    }
    // the gold ring that frames the two of them
    mesh(new THREE.TorusGeometry(1.22, 0.022, 16, 120), M.gold, b, 0, 1.5, 0.18);

    // flowers: white and blush roses with leaves, in gold urns at both ends and up the ring
    // a rose: a closed bud inside two rings of cupped petals, merged into one shape for instancing
    const parts: THREE.BufferGeometry[] = [];
    const petal = (r: number, y: number, n: number, sx: number, sy: number, tilt: number, off: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + off;
        const g = new THREE.SphereGeometry(1, 10, 8);
        g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, a, 0, "YXZ")), new THREE.Vector3(sx, sy, 0.12)));
        parts.push(g);
      }
    };
    const bud = new THREE.SphereGeometry(1, 12, 10);
    bud.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, 0.12, 0), new THREE.Quaternion(), new THREE.Vector3(0.36, 0.46, 0.36)));
    parts.push(bud);
    petal(0.22, 0.04, 4, 0.34, 0.44, 0.35, 0.4);
    petal(0.42, -0.08, 5, 0.46, 0.42, 0.95, 0);
    const roseGeo = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    const roses = new THREE.InstancedMesh(roseGeo, std({ color: 0xffffff, roughness: 0.7 }), 420);
    const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), M.leaf, 360);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const tint = new THREE.Color();
    let nr = 0;
    let nl = 0;
    const cluster = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const u = rnd() * Math.PI * 2;
        const v = Math.acos(2 * rnd() - 1);
        const x = cx + Math.sin(v) * Math.cos(u) * rx;
        const y = cy + Math.abs(Math.cos(v)) * ry * (rnd() > 0.2 ? 1 : -0.4);
        const zz = cz + Math.sin(v) * Math.sin(u) * rz;
        const s = 0.045 + rnd() * 0.035;
        if (nr < roses.count) {
          m4.compose(new THREE.Vector3(x, y, zz), q.setFromEuler(e.set(rnd() * 3, rnd() * 3, 0)), new THREE.Vector3(s, s * 0.85, s));
          roses.setMatrixAt(nr, m4);
          roses.setColorAt(nr, tint.set(rnd() > 0.7 ? 0xf2d4c8 : rnd() > 0.5 ? 0xf7efe2 : 0xffffff));
          nr++;
        }
        if (nl < leaves.count && rnd() > 0.15) {
          const ls = 0.05 + rnd() * 0.04;
          m4.compose(new THREE.Vector3(x + (rnd() - 0.5) * 0.12, y - 0.03, zz + (rnd() - 0.5) * 0.12), q.setFromEuler(e.set(rnd() * 3, rnd() * 3, rnd() * 3)), new THREE.Vector3(ls * 0.45, ls * 0.12, ls));
          leaves.setMatrixAt(nl++, m4);
        }
      }
    };
    for (const s of [-1, 1]) {
      const urn = group(b, s * 1.55, 0, 0.35);
      lathe([[0, 0], [0.14, 0], [0.12, 0.05], [0.05, 0.12], [0.05, 0.5], [0.16, 0.66], [0.2, 0.74], [0.0, 0.74]], M.gold, urn, 1, 1, 40);
      blob(b, s * 1.55, 0.35, 0.6);
      cluster(s * 1.55, 0.82, 0.35, 0.34, 0.3, 0.3, 120);
    }
    // up the lower left and right of the ring
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 1.15 + i * 0.07;
      cluster(Math.cos(a) * 1.22, 1.5 + Math.sin(a) * 1.22, 0.2, 0.09, 0.07, 0.08, 7);
      cluster(-Math.cos(a) * 1.22, 1.5 + Math.sin(a) * 1.22, 0.2, 0.09, 0.07, 0.08, 6);
    }
    roses.count = nr;
    leaves.count = nl;
    b.add(roses, leaves);

    // string lights in three swags over the set
    const bulbGeo = new THREE.SphereGeometry(0.016, 10, 8);
    const glowMat = new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 });
    for (const [y, zz, sag] of [[3.0, 1.3, 0.42], [3.1, 2.4, 0.5], [2.95, 0.4, 0.36]] as V3[]) {
      for (let i = 0; i <= 30; i++) {
        const f = i / 30;
        const x = lerp(-2.6, 2.6, f);
        const yy = y - Math.sin(f * Math.PI) * sag;
        lights.push(mesh(bulbGeo, M.bulb, b, x, yy, zz));
        const glow = new THREE.Sprite(glowMat);
        glow.position.set(x, yy, zz);
        glow.scale.setScalar(0.2);
        b.add(glow);
      }
      const wire = [0, 0.25, 0.5, 0.75, 1].map((f) => new THREE.Vector3(lerp(-2.6, 2.6, f), y - Math.sin(f * Math.PI) * sag + 0.012, zz));
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 60, 0.003, 4), M.black, b);
    }
  }

  await step();
  /* ---------- the crew's gear: two softboxes and two cameras ---------- */
  const tripod = (parent: THREE.Object3D, h: number, spread: number) => {
    const hub = new THREE.Vector3(0, h * 0.32, 0);
    const collar = new THREE.Vector3(0, h * 0.17, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const foot = new THREE.Vector3(Math.cos(a) * spread, 0, Math.sin(a) * spread);
      rod(foot, hub, 0.009, M.black, parent);
      rod(foot.clone().lerp(hub, 0.45), collar, 0.0045, M.black, parent); // the leg's brace
      mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.012, 12), M.black, parent, foot.x, 0.006, foot.z); // rubber foot
    }
    rod(collar, new THREE.Vector3(0, h, 0), 0.013, M.black, parent);
    mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.05, 16), M.black, parent, 0, hub.y, 0); // the leg lock
    mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.035, 16), M.black, parent, 0, collar.y, 0);
  };
  const softbox = (x: number, z: number, aim: V3) => {
    const g = group(scene, x, 0, z);
    tripod(g, 1.95, 0.42);
    const head = group(g, 0, 1.98, 0);
    head.lookAt(new THREE.Vector3(...aim));
    // the mount on the stand's top: a tilting bracket with its locking knob
    mesh(new RoundedBoxGeometry(0.05, 0.1, 0.045, 2, 0.01), M.black, head, 0, -0.035, -0.025);
    mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.05, 16), M.black, head, 0.045, -0.035, -0.025).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 20), M.gold, head, 0.072, -0.035, -0.025).rotation.z = Math.PI / 2;
    // the light itself, carried forward of the mount so its speed ring sits on the bracket.
    // lookAt turns the head's +Z toward the couple, so the wide mouth goes on +Z and the narrow back on -Z
    const bank = group(head, 0, 0, 0.33);
    mesh(new THREE.CylinderGeometry(0.5, 0.13, 0.42, 8, 1, true), M.matte, bank, 0, 0, -0.08).rotation.x = Math.PI / 2;
    // the rods that hold the fabric out, one along each seam (the box's corners sit at every 45 degrees
    // from +X after its turn, as do the torus's and the circle's below)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      rod(new THREE.Vector3(Math.cos(a) * 0.134, Math.sin(a) * 0.134, -0.29), new THREE.Vector3(Math.cos(a) * 0.505, Math.sin(a) * 0.505, 0.13), 0.006, M.black, bank);
    }
    // the diffuser: a glowing fabric front set just inside the mouth, held by a black octagonal frame
    mesh(new THREE.CircleGeometry(0.49, 8), M.diffuser, bank, 0, 0, 0.122);
    mesh(new THREE.TorusGeometry(0.497, 0.014, 6, 8), M.black, bank, 0, 0, 0.13);
    // speed ring capping the narrow back
    mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), M.black, bank, 0, 0, -0.31).rotation.x = Math.PI / 2;
    blob(scene, x, z, 0.9);
    // 15.7 at 0.33 m nearer the couple matches the old 21 from the mount (decay 2)
    const spot = new THREE.SpotLight(0xfff0dc, 15.7, 0, 0.62, 0.95, 2);
    bank.updateWorldMatrix(true, false);
    bank.getWorldPosition(spot.position); // inside the box, as before: the light leaves only by its mouth
    spot.castShadow = q.shadow > 0;
    spot.shadow.mapSize.setScalar(q.shadow || 512);
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.02;
    spot.shadow.radius = 6;
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = 7;
    spot.target.position.set(...aim);
    scene.add(spot, spot.target);
    return spot;
  };
  const camRig = (x: number, z: number, aim: V3) => {
    const g = group(scene, x, 0, z);
    tripod(g, 1.25, 0.36);
    const head = group(g, 0, 1.32, 0);
    head.lookAt(new THREE.Vector3(...aim));
    mesh(new RoundedBoxGeometry(0.13, 0.14, 0.24, 3, 0.015), M.black, head, 0, 0, -0.02);
    const lens = mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.16, 28), M.black, head, 0, 0, 0.17);
    lens.rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.049, 0.004, 8, 28), M.gold, head, 0, 0, 0.21);
    const mon = group(head, 0.13, 0.06, -0.02);
    mesh(new RoundedBoxGeometry(0.02, 0.09, 0.14, 2, 0.006), M.black, mon);
    mesh(new THREE.PlaneGeometry(0.12, 0.075), M.screen, mon, -0.0115, 0, 0).rotation.y = -Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.008, 10, 8), M.tally, head, 0, 0.08, 0.06);
    mesh(new RoundedBoxGeometry(0.04, 0.025, 0.16, 2, 0.008), M.black, head, 0, 0.09, -0.02);
    blob(scene, x, z, 0.8);
  };
  const keyHer = softbox(-2.3, 1.75, [-0.86, 1.1, 0]);
  const keyHim = softbox(2.3, 1.75, [0.86, 1.1, 0]);
  camRig(-1.3, 2.25, [0.86, 1.15, 0]);
  camRig(1.3, 2.25, [-0.86, 1.15, 0]);

  await step();
  /* ---------- light ---------- */
  // the dusk sky from above, the lawn from below
  const hemi = new THREE.HemisphereLight(0xd6dcf2, 0x4f5530, 0.75);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight(0xffe3bd, 1.7);
  rim.position.set(0, 4, -4);
  scene.add(rim);
  const warm = new THREE.PointLight(0xffb866, 5, 0, 2);
  warm.position.set(0, 2.6, -0.4);
  scene.add(warm);
  const wash = new THREE.SpotLight(0xfff4e6, 13, 0, 0.75, 0.9, 2);
  wash.position.set(0, 3.8, 1.6);
  wash.target.position.set(0, 1.3, -1.75);
  scene.add(wash, wash.target);

  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m.material as THREE.Material).type === "MeshBasicMaterial") return;
    m.castShadow = !m.userData.noCast;
    m.receiveShadow = true;
  });

  await step();
  /* ---------- the mize as sculpted, textured figures ----------
     Two CC0 figures from Grab3D (grab3d.com: businessman, business woman, auto-rigged), recoloured
     (her suit black and his kept blue, Ethiopian skin, black hair), cut to about 60k triangles, WebP
     textures, meshopt-compressed.
     Their download starts at the top of build(); if it fails, is too slow, or data is being saved,
     codeBodies() builds the code figures instead. */
  const seatQ = new THREE.Quaternion();
  const parQ = new THREE.Quaternion();
  const boneQ = new THREE.Quaternion();
  const relQ = new THREE.Quaternion();
  const turnQ = new THREE.Quaternion();
  const turnE = new THREE.Euler();
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  /** turn a bone so the line to its child points along dir (in the seat's space) */
  const aim = (seat: THREE.Object3D, bone: THREE.Object3D, child: THREE.Object3D, dir: [number, number, number]) => {
    bone.getWorldPosition(va);
    child.getWorldPosition(vb);
    seat.getWorldQuaternion(seatQ);
    const to = new THREE.Vector3(...dir).normalize().applyQuaternion(seatQ);
    turnQ.setFromUnitVectors(vb.sub(va).normalize(), to);
    bone.getWorldQuaternion(boneQ).premultiply(turnQ);
    bone.parent!.getWorldQuaternion(parQ);
    bone.quaternion.copy(parQ.invert().multiply(boneQ));
    bone.updateWorldMatrix(false, true);
  };
  /** a bone's seated pose, turned by (x, y, z) radians about the seat's own axes */
  const turnBone = (seat: THREE.Object3D, bone: THREE.Bone, rest: THREE.Quaternion, x: number, y: number, z: number) => {
    seat.getWorldQuaternion(seatQ);
    bone.parent!.getWorldQuaternion(parQ);
    relQ.copy(seatQ).invert().multiply(parQ); // the parent's turn relative to the seat
    turnQ.setFromEuler(turnE.set(x, y, z));
    bone.quaternion.copy(relQ).invert().multiply(turnQ).multiply(relQ).multiply(rest);
  };
  /** where each figure's mouth is, in its standing pose (metres; measured on the models) */
  const MOUTH = { her: new THREE.Vector3(0, 1.489, 0.12), him: new THREE.Vector3(0, 1.59, 0.125) };
  const BONES = ["Hips", "Spine02", "Spine01", "Spine", "neck", "Head", "head_end", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase", "LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand"];
  /** a loaded figure with one skinned mesh and every bone the seated pose uses */
  const usable = (gltf: GLTF) => {
    let skinned = false;
    gltf.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true;
    });
    return skinned && BONES.every((n) => (gltf.scene.getObjectByName(n) as THREE.Bone | undefined)?.isBone);
  };
  /** The figures' own material, refined: gentler highlights and a fine sheen on skin and cloth (one
      material covers both on these models), and textures that stay sharp at an angle. Done before
      their warm-up, so the new material's program is made with the rest. */
  const dress = (gltf: GLTF) => {
    gltf.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const was = m.material as THREE.MeshStandardMaterial;
      for (const tex of [was.map, was.normalMap, was.roughnessMap, was.metalnessMap]) if (tex) tex.anisotropy = anisotropy;
      if (!q.physical) return;
      m.material = new THREE.MeshPhysicalMaterial({
        side: was.side, // the models are double-sided (collars, cuffs, the jacket's opening)
        shadowSide: THREE.BackSide, // as before: only back faces go into the shadow map, so no speckle on the skin
        color: was.color,
        map: was.map,
        normalMap: was.normalMap,
        normalScale: was.normalScale,
        roughnessMap: was.roughnessMap,
        metalnessMap: was.metalnessMap,
        roughness: was.roughness,
        metalness: was.metalness,
        specularIntensity: 0.7,
        sheen: 0.3,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xf3e2d6),
      });
      was.dispose();
    });
  };
  const seatFigure = (pp: Person, gltf: GLTF) => {
    const fig = gltf.scene;
    let skinned: THREE.SkinnedMesh | undefined;
    fig.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) skinned = m;
    });
    const bone = (n: string) => fig.getObjectByName(n) as THREE.Bone;
    if (!skinned) return; // checked by usable() before any swap
    pp.seat.add(fig);
    fig.updateMatrixWorld(true);
    // the mouth, carried in the head's own space so it follows the pose
    const mouthLocal = bone("Head").worldToLocal(pp.seat.localToWorld((pp.her ? MOUTH.her : MOUTH.him).clone()));
    if (pp.her) {
      // gold at her throat and ears, placed on the standing figure (metres, measured on the model),
      // then handed to the bones so the seated pose carries it
      const neck = group(pp.seat);
      const ring: THREE.Vector3[] = [];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ring.push(new THREE.Vector3(-0.004 + Math.sin(a) * 0.05, 1.41 - 0.022 * (0.5 + 0.5 * Math.cos(a)), -0.018 + Math.cos(a) * 0.049));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 96, 0.0011, 5, true), M.gold, neck);
      const cross = group(neck, -0.004, 1.373, 0.034);
      cross.rotation.x = -0.15;
      cross.scale.setScalar(0.8);
      mesh(new THREE.BoxGeometry(0.006, 0.034, 0.003), M.gold, cross);
      mesh(new THREE.BoxGeometry(0.024, 0.006, 0.003), M.gold, cross, 0, 0.004, 0);
      for (const [cx, cy] of [[0, 0.019], [0, -0.016], [0.013, 0.004], [-0.013, 0.004]]) {
        const d = mesh(new THREE.BoxGeometry(0.0075, 0.0075, 0.003), M.gold, cross, cx, cy, 0);
        d.rotation.z = Math.PI / 4;
      }
      bone("Spine").attach(neck);
      const ears = group(pp.seat);
      for (const x of [-0.075, 0.075]) {
        mesh(new THREE.SphereGeometry(0.0045, 12, 8), M.gold, ears, x, 1.511, 0.004);
        const hoop = mesh(new THREE.TorusGeometry(0.008, 0.0013, 6, 20), M.gold, ears, x * 1.03, 1.499, 0.004);
        hoop.rotation.y = Math.PI / 2;
      }
      bone("Head").attach(ears);
      for (const g of [neck, ears]) g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = o.receiveShadow = true) : null));
    }
    /* Sitting in the chair, not in it (measured against the chair's parts on the posed models): the
       hips on the cushion (top at 0.49) with a centimetre of give, clear of the back, the knees past
       the seat's front edge and the shins angled a little forward, so the calves clear the seat and
       the soles rest on the rug. He is taller: his shins reach further forward and his thighs run level. */
    const sit = pp.her ? { y: 0.63, z: 0, thigh: -0.03, shin: 0.12 } : { y: 0.63, z: 0.01, thigh: -0.02, shin: 0.21 };
    const hips = bone("Hips").getWorldPosition(new THREE.Vector3());
    pp.seat.worldToLocal(hips);
    fig.position.set(-hips.x, sit.y - hips.y, sit.z - hips.z);
    fig.updateMatrixWorld(true);
    // the figures face +z like the seat, and their own left is +x
    const pose: [string, string, [number, number, number]][] = [
      ["Spine02", "Spine01", [0, 1, -0.12]],
      ["Spine01", "Spine", [0, 1, -0.06]],
      ["Spine", "neck", [0, 1, 0.04]],
      ["neck", "Head", [0, 1, 0.12]],
      ["Head", "head_end", [0, 1, 0.02]],
      ["LeftUpLeg", "LeftLeg", [0.1, sit.thigh, 1]],
      ["RightUpLeg", "RightLeg", [-0.1, sit.thigh, 1]],
      ["LeftLeg", "LeftFoot", [0.04, -1, sit.shin]],
      ["RightLeg", "RightFoot", [-0.04, -1, sit.shin]],
      ["LeftFoot", "LeftToeBase", [0.06, -0.4, 1]],
      ["RightFoot", "RightToeBase", [-0.06, -0.4, 1]],
      ["LeftArm", "LeftForeArm", [0.14, -1, 0.3]],
      ["RightArm", "RightForeArm", [-0.14, -1, 0.3]],
      ["LeftForeArm", "LeftHand", [-0.32, -0.4, 1]],
      ["RightForeArm", "RightHand", [0.32, -0.4, 1]],
    ];
    for (const [a, b, d] of pose) aim(pp.seat, bone(a), bone(b), d);
    // a blush rose on the left lapel (on the jacket's surface, measured on the seated figures), carried
    // by the chest so it moves with them
    pp.spray.position.copy(pp.her ? new THREE.Vector3(0.08, 0.92, 0.14) : new THREE.Vector3(0.1, 1.02, 0.108));
    pp.spray.scale.setScalar(pp.her ? 0.9 : 1);
    pp.spray.visible = true;
    bone("Spine").attach(pp.spray);
    // the mic moves to the new mouth
    const mouth = pp.seat.worldToLocal(bone("Head").localToWorld(mouthLocal));
    pp.stand.parent?.remove(pp.stand);
    pp.stand.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        if (m.material === pp.led.material) (m.material as THREE.Material).dispose();
      }
    });
    const mic = micStand(pp.seat, mouth, pp.her);
    mic.stand.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.Material).type !== "MeshBasicMaterial") m.castShadow = m.receiveShadow = true;
    });
    pp.stand = mic.stand;
    pp.led = mic.led;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false; // its bounds are the standing pose's
    const mat = skinned.material as THREE.MeshStandardMaterial;
    for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) if (t && !textures.includes(t)) textures.push(t);
    if (pp.body) pp.body.pelvis.visible = false;
    const rest = new Map<THREE.Bone, THREE.Quaternion>();
    const rig: Rig = { mesh: skinned, head: bone("Head"), spine: bone("Spine02"), chest: bone("Spine01"), fore: [bone("RightForeArm"), bone("LeftForeArm")], rest };
    for (const b of [rig.head, rig.spine, rig.chest, ...rig.fore]) rest.set(b, b.quaternion.clone());
    pp.rig = rig;
  };

  /* ---------- glow and focus (bigger screens) ---------- */
  let composer: EffectComposer | null = null;
  let bokeh: BokehPass | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (rich) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bokeh = new BokehPass(scene, camera, { focus: 2, aperture: 0, maxblur: 0.008 });
    composer.addPass(bokeh);
    // only what is far brighter than white glows: the bulbs, the softbox faces, candle flames
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.42, 0.45, 1.6);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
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
  const keyAt = (u: number, k: "fov" | "fit" | "ty" | "tx" | "dof") => {
    const f = u * (KEYS.length - 1);
    const i = Math.min(KEYS.length - 2, Math.floor(f));
    return lerp(KEYS[i][k], KEYS[i + 1][k], f - i);
  };

  /* ---------- running it ---------- */
  let progress = 0;
  let compiled = false; // no frame is drawn before the shaders are compiled (see warmUp)
  let shown = 0; // the progress the camera has caught up to (eases out scroll jumps)
  let afterFirstFrame: (() => void) | null = null; // the first frame (shaders compiled) can block for seconds
  const columnQ = window.matchMedia("(min-width: 900px) and (min-aspect-ratio: 21/20)"); // as in site.css: the words in a left column
  let w = 0;
  let h = 0;
  let raf = 0;
  let visible = true;
  let last = performance.now();
  let frameNo = 0;
  const t0 = last;
  const talk = [0, 0]; // how much each of them is talking right now, eased

  const resize = () => {
    w = host.clientWidth;
    h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(w, h);
    camera.aspect = w / h;
    request();
  };

  const pose = (now: number) => {
    const t = (now - t0) / 1000;
    const who = speakerAt(shown);
    const turn = Math.floor(t / 4.2) % 2; // in the wide shots they take turns
    const speaking = who === -1 ? turn : who;
    people.forEach((pp, i) => {
      const goal = speaking === i ? 1 : 0;
      talk[i] += (goal - talk[i]) * (still ? 1 : 0.06);
      const k = talk[i];
      const ph = t * (i ? 1.07 : 1) + i * 1.7;
      const breath = still ? 0 : Math.sin(ph * 1.6) * 0.008;
      const rig = pp.rig;
      if (rig) {
        // the same moves on the loaded figure's bones, about the seat's axes
        const toward = pp.her ? 0.42 : -0.42;
        const r = rig.rest;
        turnBone(pp.seat, rig.spine, r.get(rig.spine)!, k * 0.06, 0, 0);
        turnBone(pp.seat, rig.chest, r.get(rig.chest)!, -breath * 1.5, 0, 0);
        turnBone(
          pp.seat,
          rig.head,
          r.get(rig.head)!,
          0.05 + (still ? 0 : k * 0.05 * Math.sin(ph * 3.1) + (1 - k) * 0.03 * Math.sin(ph * 0.7)),
          toward + (still ? 0 : k * 0.08 * Math.sin(ph * 1.3)),
          (1 - k) * (pp.her ? 0.07 : -0.06),
        );
        const g = still ? k * 0.5 : k * (0.55 + 0.35 * Math.sin(ph * 2.3));
        turnBone(pp.seat, rig.fore[0], r.get(rig.fore[0])!, -(pp.her ? g * 0.4 : 0) * 0.7, 0, 0);
        turnBone(pp.seat, rig.fore[1], r.get(rig.fore[1])!, -g * 0.7, 0, 0);
        (pp.led.material as THREE.MeshBasicMaterial).color.setRGB(0.25 + k * 0.95, 0.08 + k * 0.12, 0.06);
        return;
      }
      const b = pp.body;
      if (!b) return; // nobody in the chair yet (the scene is still hidden)
      b.chest.scale.y = 1 + breath;
      // towards the other one, nodding while they talk, a listening tilt while they don't
      const toward = pp.her ? 0.42 : -0.42;
      b.head.rotation.set(
        0.05 + (still ? 0 : k * 0.05 * Math.sin(ph * 3.1) + (1 - k) * 0.03 * Math.sin(ph * 0.7)),
        toward + (still ? 0 : k * 0.08 * Math.sin(ph * 1.3)),
        (1 - k) * (pp.her ? 0.07 : -0.06),
      );
      b.spine.rotation.x = -0.15 + k * 0.06;
      // hands: resting in the lap, one lifting to gesture while talking
      const [a0, a1] = b.arms;
      const g = still ? k * 0.5 : k * (0.55 + 0.35 * Math.sin(ph * 2.3));
      for (const [a, s, lift] of [[a0, -1, pp.her ? g * 0.4 : 0], [a1, 1, g]] as [Arm, number, number][]) {
        a.shoulder.rotation.set(-0.16 - lift * 0.45, 0, -s * 0.06 + s * lift * 0.18);
        a.elbow.rotation.set(-1.02 - lift * 0.62, 0, -s * (0.34 - lift * 0.2));
        a.hand.rotation.set(0.12 - lift * 0.3, s * lift * 0.5, -s * 0.2);
      }
      (pp.led.material as THREE.MeshBasicMaterial).color.setRGB(0.25 + k * 0.95, 0.08 + k * 0.12, 0.06);
    });
    for (let i = 0; i < lights.length; i++) {
      const tw = still ? 1 : 0.85 + 0.15 * Math.sin(t * 1.3 + i * 2.1);
      lights[i].scale.setScalar(tw);
    }
  };

  const draw = (now: number) => {
    const dt = Math.min(64, now - last);
    last = now;
    shown = still ? progress : shown + (progress - shown) * (1 - Math.exp(-dt / 110));
    if (Math.abs(progress - shown) < 1e-4) shown = progress;
    const u = pathAt(shown);
    posCurve.getPoint(u, camPos);
    lookCurve.getPoint(u, camLook);
    // a hand-held camera: the slightest drift
    if (!still) {
      const s = (now - t0) / 1000;
      camPos.x += Math.sin(s * 0.53) * 0.012;
      camPos.y += Math.sin(s * 0.71 + 1) * 0.008;
    }
    // tall screens: widen the wide shots (stepping back a little too) and move the picture (ty)
    const a = camera.aspect || 1;
    const widen = a < 1.2 ? 1 + (Math.pow(1.2 / a, 0.72) - 1) * keyAt(u, "fit") : 1;
    const fov = (2 * Math.atan(Math.tan((keyAt(u, "fov") * Math.PI) / 360) * widen) * 180) / Math.PI;
    if (a < 1.2) camPos.lerp(camLook, -(widen - 1) * 0.12);
    camera.fov = fov;
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const shift = a < 1 ? keyAt(u, "ty") * clamp01((1 - a) / 0.4) : 0;
    const side = columnQ.matches ? keyAt(u, "tx") * clamp01((a - 0.95) / 0.3) : 0; // where the words stand in a column on the left
    if (Math.abs(shift) > 0.001 || Math.abs(side) > 0.001) camera.setViewOffset(w, h, -w * side, h * shift, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();

    // the end of the scroll: the garden brightens to white, into the page. The guests go first, while the
    // camera is still low: seen from above, a photo on a screen would show itself as one.
    const white = smooth(clamp01((shown - 0.84) / 0.14));
    renderer.toneMappingExposure = 1 + white * 1.4;
    const gone = smooth(clamp01((shown - 0.82) / 0.07)); // the guests fading out
    (scene.background as THREE.Color).copy(DUSK_SKY).lerp(WHITE, white);
    // as the guests go, the far lawn melts into the sky (no hard line where the lawn ends)
    scene.fog!.color.copy(FAR_LAWN).lerp(DUSK_SKY, gone).lerp(WHITE, white);
    M.floor.color.copy(GRASS).lerp(WHITE, white);
    guests.opacity = 1 - gone;
    guestScreen.o.visible = guestsIn && guests.opacity > 0.001; // once the photo is in and warmed
    keyHer.intensity = keyHim.intensity = 21 * (1 - white * 0.4);
    M.blob.opacity = 1 - white * 0.7;

    pose(now);
    if (shadowsLive && (still || frameNo++ % 3 === 0)) renderer.shadowMap.needsUpdate = true;
    if (usePost && composer && bokeh) {
      // shallow focus on whoever the camera is looking at, only in the close-ups
      const ap = keyAt(u, "dof") * 0.0022;
      // until the stage is shown the focus pass runs anyway, so its depth programs (the figures' too) are
      // made on hidden frames, not at the first close-up
      bokeh.enabled = ap > 0.00002 || !revealed;
      const uni = bokeh.uniforms as Record<string, { value: number }>;
      uni.focus.value = camera.position.distanceTo(camLook);
      uni.aperture.value = ap;
      composer.render();
    } else renderer.render(scene, camera);
    if (!part.frame) {
      part.frame = 1;
      report();
    }
    if (afterFirstFrame) {
      const f = afterFirstFrame;
      afterFirstFrame = null;
      f();
    }
  };

  /* The governor: frames that keep running long (under 25 a second on average over 2.5 s) step the
     quality down, never back up: the glow and focus pass, then sharpness, then the shadows' redraws.
     When nothing is left, the page is told to show the still pictures instead. Each frame counts for
     250 ms at most, so a single hitch can't tip a window, yet a device slow all along is caught; a
     device that only ever runs 30 frames a second (a phone saving battery) stays clear of it. */
  let usePost = rich;
  let shadowsLive = q.shadow > 0;
  let slowSent = false;
  let governing = false; // from the moment the stage is shown (ready): loading is not the device
  let lastLoop = 0; // 0 = the next frame starts a fresh window (after a pause: hidden, off screen, parked)
  let elapsed = 0; // ms of real time in this window
  let judged = 0; // the same, each frame counted as 250 ms at most
  let frames = 0;
  /** after a pause, a step down or a warm-up, the time it took is not the device's: start again */
  const freshWindow = () => {
    lastLoop = elapsed = judged = frames = 0;
  };
  const setDpr = (d: number) => {
    dpr = d;
    renderer.setPixelRatio(d);
    resize();
  };
  let leavingPost = false;
  const stepDown = () => {
    if (usePost) {
      // drawing on the screen needs its own programs: made in the background first, then the switch
      if (!leavingPost) {
        leavingPost = true;
        warmUp(scene, 0, null).then(() => {
          usePost = false;
          freshWindow();
        });
      }
    } else if (dpr > 1.01) setDpr(Math.max(1, dpr * 0.8));
    else if (shadowsLive) shadowsLive = false;
    else if (dpr > 0.76) setDpr(0.75);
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
    // Judged every 2.5 s, on the mean frame. A frame counts as 250 ms at most, so one hitch (a clean-up,
    // a warm-up) can't tip a window on its own, while frames that are all long still do within one.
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
    govern(now);
    draw(now);
    if (visible && !still) raf = requestAnimationFrame(loop);
  };
  function request() {
    if (!raf && visible && compiled) raf = requestAnimationFrame(loop);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  let seen = true; // on screen (the tab may still be hidden)
  let pendingSwap: (() => void) | null = null; // figures that arrived after the scene was shown
  const io = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    if (!seen && pendingSwap) {
      pendingSwap();
      pendingSwap = null;
    }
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

  // the figures (their download started at the top of build)
  let stopped = false;

  /* Shaders are compiled before any frame needs them. Where the GPU compiles in the background
     (KHR_parallel_shader_compile) three.js does it without holding up the page. Elsewhere they are
     done a material at a time, each followed by a breath, so the page never freezes for the whole set
     at once; asking for a program's link status is what makes the driver finish it there and then.
     One warm-up at a time (the figures may arrive while the set is still warming). */
  const parallel = renderer.extensions.has("KHR_parallel_shader_compile");
  let warming = Promise.resolve();
  /** A program is made for where it draws: the glow and focus passes draw the set into an image first,
      which needs other programs than drawing it on the screen (three.js reads the render target). */
  const drawsInto = () => (usePost && composer ? composer.readBuffer : null);
  const compileFor = (o: THREE.Object3D, target: THREE.WebGLRenderTarget | null, cam: THREE.Camera, lit: THREE.Scene | null) => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      return parallel ? renderer.compileAsync(o, cam, lit) : (renderer.compile(o, cam, lit), null);
    } finally {
      renderer.setRenderTarget(before);
    }
  };
  const asked = new Set<object>();
  /** Finishes the programs made so far. Chrome links in the background and only waits for it when a
      program is first used, which three.js does on its first draw (reading the link log, then the
      uniforms): done here instead, a program at a time, between breaths. */
  const finishLinks = () => {
    for (const p of renderer.info.programs ?? []) {
      if (asked.has(p)) continue;
      asked.add(p);
      (p as unknown as { getUniforms?(): unknown }).getUniforms?.();
    }
  };
  const sent = new Set<THREE.Texture>();
  /** a material's pictures, sent to the GPU now rather than on the frame that first shows them */
  const sendTextures = (m: THREE.Material) => {
    for (const v of Object.values(m)) {
      if (v instanceof THREE.Texture && !sent.has(v) && v.image) {
        sent.add(v);
        renderer.initTexture(v);
      }
    }
  };
  const warmSlices = async (root: THREE.Object3D, share: number, target: THREE.WebGLRenderTarget | null) => {
    if (stopped) return;
    const firstUse = new Map<THREE.Material, THREE.Object3D>(); // one object per material
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mm of Array.isArray(m) ? m : [m]) if (!firstUse.has(mm)) firstUse.set(mm, o);
    });
    if (parallel) await (compileFor(root, target, camera, scene) ?? Promise.resolve()).catch(() => undefined);
    for (const [m, o] of firstUse) {
      if (stopped) return;
      if (!parallel) {
        compileFor(o, target, camera, scene);
        finishLinks();
      }
      sendTextures(m);
      part.warm = Math.min(1, part.warm + share / firstUse.size);
      report();
      await tick();
    }
    report();
  };
  const warmUp = (root: THREE.Object3D, share: number, target = drawsInto()) =>
    (warming = warming.then(() => warmSlices(root, share, target)).finally(freshWindow));
  /** the glow and focus passes' own shaders (each drawn on a flat quad, with no lights, into an image) */
  const warmPost = () =>
    (warming = warming.then(async () => {
      if (!composer || stopped) return;
      const mats = new Set<THREE.Material>();
      for (const pass of composer.passes) {
        if (pass instanceof OutputPass) continue; // it sets its own defines on its first frame
        for (const v of Object.values(pass)) {
          for (const m of Array.isArray(v) ? v : [v]) if (m instanceof THREE.ShaderMaterial) mats.add(m);
        }
      }
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
      const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      for (const m of mats) {
        if (stopped) break;
        quad.material = m;
        await (compileFor(quad, composer.writeBuffer, flatCam, null) ?? Promise.resolve()).catch(() => undefined);
        finishLinks();
        await tick();
      }
      quad.geometry.dispose();
    }));
  let revealed = false; // the hero has been revealed (ready settled)
  let waiting: GLTF[] = []; // a late pair held for pendingSwap
  /** free figures that never joined the scene */
  const dropFigures = (gs: GLTF[]) => {
    for (const g of gs) {
      g.scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        const mm = m.material as THREE.MeshStandardMaterial;
        [mm.map, mm.normalMap, mm.roughnessMap, mm.metalnessMap].forEach((t) => t?.dispose());
        mm.dispose();
        if (m.isSkinnedMesh) m.skeleton.dispose();
      });
    }
  };
  /** the figures built in code, in any chair still empty: for saved data, a failed load or a slow line */
  const codeBodies = () => {
    if (stopped) return;
    for (const pp of people) {
      if (pp.body || pp.rig) continue;
      pp.body = codeBody(pp.seat, pp.her);
      pp.body.pelvis.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && (m.material as THREE.Material).type !== "MeshBasicMaterial") {
          m.castShadow = !m.userData.noCast;
          m.receiveShadow = true;
        }
      });
    }
    renderer.shadowMap.needsUpdate = true;
    request();
  };
  /** never throws: a failure here must still let the hero be shown */
  const safeCodeBodies = () => {
    try {
      codeBodies();
    } catch {
      // the chairs stay empty; the set still shows
    }
  };
  let late: ReturnType<typeof setTimeout> | undefined;
  // the guests go up the moment their photo is in (usually long before the figures)
  const guestsUp = guestsLoading
    .then((t) => {
      if (!t) return; // the photo failed: the screen stays hidden, the plain dusk sky shows instead
      if (stopped) {
        t.dispose();
        return;
      }
      guestScreen.fit(t);
      textures.push(t);
      guests.map = t;
      guests.needsUpdate = true;
      // with a picture it is another program: made (and the picture sent) before it first shows
      return warmUp(guestScreen.o, 0).then(() => {
        if (stopped) return;
        guestsIn = true;
        request();
      });
    })
    .catch(() => undefined);
  const figuresReady = saveData
    ? Promise.resolve().then(safeCodeBodies)
    : new Promise<void>((done) => {
        const settle = () => {
          revealed = true;
          done();
        };
        // A slow line: 6 s after the first frame (whose shader set-up can block the page for seconds)
        // and still downloading, show the scene with the code figures meanwhile. Files already in are
        // only decoding, so wait for them, up to 15 s in all.
        let firstAt = 0;
        const check = () => {
          if (stopped) return;
          if (filesIn.size >= 2 && performance.now() - firstAt < 15000) {
            late = setTimeout(check, 400);
            return;
          }
          safeCodeBodies();
          settle();
        };
        afterFirstFrame = () => {
          firstAt = performance.now();
          late = setTimeout(check, 6000);
        };
        figuresLoading
          .then(async (pair) => {
            if (!pair) throw new Error("figures did not load");
            const [a, b] = pair;
            if (stopped) {
              dropFigures([a, b]);
              return;
            }
            if (!usable(a) || !usable(b)) throw new Error("figure without its skeleton");
            dress(a);
            dress(b);
            // their shaders, before they join the scene, so no visible frame has to stop for them
            await warmUp(a.scene, 0.2);
            await warmUp(b.scene, 0.2);
            if (stopped) {
              dropFigures([a, b]);
              return;
            }
            const swap = () => {
              seatFigure(her, a);
              seatFigure(him, b);
              renderer.shadowMap.needsUpdate = true;
              request();
            };
            // never change bodies in front of the visitor: a late pair waits until the hero is off screen
            if (revealed && seen) {
              waiting = [a, b];
              pendingSwap = () => {
                waiting = [];
                swap();
              };
              return;
            }
            swap();
          })
          .catch(() => {
            safeCodeBodies(); // a figure that will not load or pose: build them in code instead
          })
          .finally(() => {
            clearTimeout(late);
            afterFirstFrame = null;
            settle();
          });
      });
  // shown with the guests, unless their photo is still on its way 3 s after the figures are ready
  const ready = figuresReady
    .then(() => Promise.race([guestsUp, new Promise<void>((r) => setTimeout(r, 3000))]))
    .then(() => {
      part.build = part.bytes = part.warm = part.frame = 1;
      report();
      revealed = true; // (the saved-data path never set it)
      governing = true;
      freshWindow();
    });

  /* Off the page and back (engine.ts keeps a loaded stage while the visitor is on other pages). */
  let parked = false;
  const park = () => {
    if (parked || stopped) return;
    parked = true;
    seen = false;
    if (pendingSwap) {
      pendingSwap(); // off screen now: the late figures can take their seats
      pendingSwap = null;
    }
    visible = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    canvas.remove();
  };
  const attach = (into: HTMLElement) => {
    if (stopped || !parked) return;
    parked = false;
    host = into;
    into.appendChild(canvas);
    ro.observe(into);
    io.observe(into);
    document.addEventListener("visibilitychange", onVis);
    seen = true;
    visible = !document.hidden;
    last = performance.now();
    freshWindow();
    resize();
  };

  // the shaders, a material at a time; then the first frame
  await warmUp(scene, 0.6);
  await warmPost();
  compiled = true;
  resize();

  return {
    setProgress(p: number) {
      progress = clamp01(p);
      request();
    },
    ready,
    park,
    attach,
    stop() {
      stopped = true;
      parked = false;
      manager.abort(); // a download still in flight
      clearTimeout(late);
      dropFigures(waiting);
      pendingSwap = null;
      people.forEach((pp) => pp.rig?.mesh.skeleton.dispose());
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
      bokeh?.dispose();
      bloom?.dispose();
      composer?.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
