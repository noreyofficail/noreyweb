/* The photo well, the second scene on the home page. Rings of curved photo screens line a dark
   shaft that narrows as it goes down, ending in a pool of warm gold light. A woven tibeb band runs
   round the rim and a thin gold line round the top of each ring. Scrolling dives the camera down
   the shaft in a slow corkscrew; the deeper rings turn faster, and at the bottom the camera looks
   into the gold, where the section's words appear (they are HTML, over the canvas).

   Everything is built here in code; the photos are the site's own (passed in by the page). Loaded
   on demand by dom/home.ts, only when scripts run, motion is allowed and WebGL works. */
import * as THREE from "three";

export type WellPhoto = { src: string; w: number; h: number };
export type Well = { setProgress(p: number): void; stop(): void };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const DARK = new THREE.Color("#252422"); // deep charcoal, as .well in site.css
const GOLD = new THREE.Color("#d6b06a");

/* the shaft: ring k is SHRINK^k the size of the top ring */
const RINGS = 6;
const R0 = 2.7; // top ring radius
const H0 = 1.25; // top ring height
const GAP0 = 0.16; // space between rings
const SHRINK = 0.86;
const LEAN = 0.26; // the screens lean back: each ring is wider at its top than its bottom (radius change / height)

export function mountWell(host: HTMLElement, photos: WellPhoto[]): Well {
  const canvas = document.createElement("canvas");
  canvas.className = "well__canvas";
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  try {
    return build(host, photos, canvas, renderer);
  } catch (e) {
    // a build that fails part way must not leave a canvas or a GL context behind
    canvas.remove();
    renderer.dispose();
    renderer.forceContextLoss();
    throw e;
  }
}

function build(host: HTMLElement, photos: WellPhoto[], canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer): Well {
  const phone = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.6 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = DARK.clone();
  scene.fog = new THREE.Fog(DARK.clone(), 2.5, 13);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  let stopped = false;

  /* ---------- the rings of screens ---------- */
  const per = phone ? 7 : 8;
  const slot = (Math.PI * 2) / per;
  const arc = slot * 0.9; // a little dark gap between neighbouring screens
  // a screen's shape is the same in every ring (they all scale together), so one crop fits all
  const screenAspect = ((R0 - (H0 * LEAN) / 2) * arc) / H0;

  /** a curved screen: a slice of a cone, seen from inside (u runs left to right from inside) */
  const screenGeo = (rTop: number, h: number, a0: number) => {
    const segs = 20;
    const rBot = rTop - h * LEAN;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (arc * i) / segs;
      pos.push(Math.sin(a) * rTop, 0, Math.cos(a) * rTop, Math.sin(a) * rBot, -h, Math.cos(a) * rBot);
      // from inside, a growing angle moves to the left on screen, so u runs the other way
      uv.push(1 - i / segs, 1, 1 - i / segs, 0);
      if (i < segs) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    geos.push(g);
    return g;
  };

  /* One material per photo and ring, dark until the picture arrives, then cropped to fill the screen
     (faces sit high, so a tall photo keeps its top). The deeper rings take on the gold of the pool. */
  const loader = new THREE.TextureLoader();
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const users: THREE.MeshBasicMaterial[][] = photos.map(() => []);
  const warmth = (k: number) => new THREE.Color(0xffffff).lerp(new THREE.Color(0xffd79a), k / (RINGS - 1));
  const screenMat = (photo: number, k: number) => {
    const list = users[photo];
    const have = list.find((m) => m.userData.ring === k);
    if (have) return have;
    const m = new THREE.MeshBasicMaterial({ color: 0x2a221c, side: THREE.DoubleSide });
    m.userData = { ring: k, warm: warmth(k) };
    mats.push(m);
    list.push(m);
    return m;
  };
  const loadPhotos = () =>
    photos.forEach((ph, i) =>
      loader.load(ph.src, (tex) => {
        if (stopped) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = anisotropy;
        const pa = ph.w / ph.h;
        if (pa > screenAspect) {
          tex.repeat.set(screenAspect / pa, 1);
          tex.offset.set((1 - tex.repeat.x) / 2, 0);
        } else {
          tex.repeat.set(1, pa / screenAspect);
          tex.offset.set(0, (1 - tex.repeat.y) * 0.72);
        }
        texs.push(tex);
        users[i].forEach((m) => {
          m.map = tex;
          m.color.copy(m.userData.warm);
          m.needsUpdate = true;
        });
      }),
    );
  const blank = new THREE.MeshBasicMaterial({ color: 0x2a221c, side: THREE.DoubleSide });
  mats.push(blank);

  const rimMat = new THREE.MeshBasicMaterial({ color: GOLD });
  mats.push(rimMat);
  const rings: THREE.Group[] = [];
  const ringTop: number[] = []; // y of each ring's top edge
  const ringR: number[] = []; // radius at each ring's top edge
  let y = 0;
  for (let k = 0; k < RINGS; k++) {
    const s = SHRINK ** k;
    const r = R0 * s;
    const h = H0 * s;
    const ring = new THREE.Group();
    ring.position.y = y;
    for (let i = 0; i < per; i++) {
      // each ring starts five photos further on, so the same photo rarely sits near itself
      const m = photos.length ? screenMat((i + k * 5) % photos.length, k) : blank;
      ring.add(new THREE.Mesh(screenGeo(r, h, i * slot + (k % 2 ? slot / 2 : 0)), m));
    }
    const line = new THREE.TorusGeometry(r + 0.015, 0.008 * s + 0.004, 6, 128);
    geos.push(line);
    const rim = new THREE.Mesh(line, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05 * s;
    ring.add(rim);
    scene.add(ring);
    rings.push(ring);
    ringTop.push(y);
    ringR.push(r);
    y -= h + GAP0 * s;
  }
  const bottom = y;
  const rBottom = ringR[RINGS - 1] - H0 * SHRINK ** (RINGS - 1) * LEAN;

  /* ---------- the rim: a woven tibeb band, and the dark floor round the opening ---------- */
  {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = "#efe6d4";
      g.fillRect(0, 0, 1024, 64);
      g.fillStyle = "#c79a45";
      g.fillRect(0, 4, 1024, 6);
      g.fillRect(0, 54, 1024, 6);
      for (let x = 0; x < 1024; x += 32) {
        g.fillStyle = (x / 32) % 2 ? "#2f6b4f" : "#9e2f2a";
        g.beginPath();
        g.moveTo(x + 16, 16);
        g.lineTo(x + 28, 32);
        g.lineTo(x + 16, 48);
        g.lineTo(x + 4, 32);
        g.closePath();
        g.fill();
        g.fillStyle = "#c79a45";
        g.fillRect(x + 14, 30, 4, 4);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    texs.push(tex);
    const bandMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    mats.push(bandMat);
    const bandGeo = new THREE.CylinderGeometry(R0 + 0.03, R0 + 0.03, 0.16, 128, 1, true);
    geos.push(bandGeo);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.y = 0.16;
    scene.add(band);
    const floorGeo = new THREE.RingGeometry(R0 + 0.03, 14, 128, 1);
    geos.push(floorGeo);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x1c1612 });
    mats.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.24;
    scene.add(floor);
  }

  /* ---------- the pool of gold light at the bottom ---------- */
  {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    if (g) {
      const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grd.addColorStop(0, "rgba(255,246,222,1)");
      grd.addColorStop(0.35, "rgba(240,200,120,0.9)");
      grd.addColorStop(0.75, "rgba(190,130,50,0.35)");
      grd.addColorStop(1, "rgba(150,95,30,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    texs.push(tex);
    const poolMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    mats.push(poolMat);
    const poolGeo = new THREE.CircleGeometry(rBottom * 1.02, 64);
    geos.push(poolGeo);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = bottom - 0.05;
    scene.add(pool);
  }
  /* ---------- the camera: from above the opening, down the shaft in a corkscrew, into the gold ---------- */
  const radiusAt = (yy: number) => {
    for (let k = 0; k < RINGS; k++) {
      const h = H0 * SHRINK ** k;
      if (yy >= ringTop[k] - h) return lerp(ringR[k], ringR[k] - h * LEAN, clamp01((ringTop[k] - yy) / h));
    }
    return rBottom;
  };
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const place = (p: number, t: number) => {
    const e = p * 0.85 + smooth(p) * 0.15;
    const yy = lerp(2.1, bottom + 2.3, e);
    const r = radiusAt(Math.min(0, yy));
    const phi = -e * 2.6 + Math.sin(t * 0.25) * 0.02;
    const ro = r * 0.32 * smooth(p / 0.2);
    pos.set(Math.sin(phi) * ro, yy, Math.cos(phi) * ro);
    // looking down into the opening, then across at the far wall and a little down, then down into the pool
    const into = smooth((0.3 - yy) / 1.6); // only once below the rim
    look.set(-Math.sin(phi) * r * 0.62 * into, yy - lerp(4.2, 1.5, into), -Math.cos(phi) * r * 0.62 * into);
    const end = smooth((p - 0.78) / 0.2);
    look.lerp(new THREE.Vector3(0, bottom - 3, 0), end);
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.fov = (phone ? 72 : 60) + end * 8;
    camera.updateProjectionMatrix();
    // the deeper rings turn faster, like water near a drain
    rings.forEach((ring, k) => (ring.rotation.y = (t * 0.035 + p * 0.8) * (1 + 0.5 * k)));
  };

  /* ---------- drawing ---------- */
  let target = 0;
  let shown = 0;
  let raf = 0;
  let seen = true;
  let last = performance.now();
  const t0 = last;
  const resize = () => {
    const w = host.clientWidth || innerWidth;
    const h = host.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const draw = (now: number) => {
    raf = 0;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    shown += (target - shown) * (1 - Math.exp(-dt / 0.12)); // the scroll, eased
    place(shown, (now - t0) / 1000);
    renderer.render(scene, camera);
    if (seen && !document.hidden) raf = requestAnimationFrame(draw);
  };
  const wake = () => {
    if (!raf && seen && !document.hidden && !stopped) {
      last = performance.now();
      raf = requestAnimationFrame(draw);
    }
  };
  resize();
  place(0, 0);
  renderer.render(scene, camera); // if this throws, nothing below is left to clean up
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    wake();
  });
  io.observe(host);
  const onVis = () => wake();
  document.addEventListener("visibilitychange", onVis);
  loadPhotos();
  wake();

  return {
    setProgress(p: number) {
      target = clamp01(p);
      wake();
    },
    stop() {
      stopped = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
