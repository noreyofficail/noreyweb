/* Which stage a device gets, and keeping it once it is loaded.

   The tier is decided before three.js is fetched, from what the browser says about the device:
     still — no WebGL 2, a software GPU, the visitor saving data, or 2 GB / 2 cores or less: a picture of
             the set (public/stage/still-*), no 3D at all
     low   — a weak GPU or 4 GB or less: one pixel per pixel, no shadow maps, plain materials
     mid   — phones and tablets
     high  — everything else: the glow and the shallow focus too
   While it runs, the stage steps itself down if frames keep running long, and asks for the picture
   when nothing is left to give up (stage-scene.ts, the governor). Add ?stage=high|mid|low|still to the
   address to try a tier; the stage then keeps it.

   Once loaded, the stage is kept while the visitor is on other pages of the site, so coming back to
   the home page shows it at once (its canvas leaves the page and nothing draws meanwhile). The low
   tier is not kept, to give its memory back; nor is a stage left unvisited for ten minutes. */
import type { Stage, StageHooks, Tier } from "./stage-scene";

export type StageTier = Tier | "still";

const TIERS: StageTier[] = ["high", "mid", "low", "still"];
/** GPUs that run the full set slowly: older Mali, Adreno 300–500 and 610–613, PowerVR, early Intel HD */
const WEAK_GPU = /mali-(?:[2-4]\d\d|t\d+|g(?:31|51|52|57))\b|adreno[^\d]*(?:[3-5]\d\d|61[0-3])\b|powervr|videocore|intel\(r\) hd graphics(?: [2-5]\d{3})?\b/i;
const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** the GPU's name and texture limit, from a throwaway context; null when WebGL 2 is missing or software */
function probeGpu(): { name: string; maxTex: number } | null {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { name, maxTex };
  } catch {
    return null;
  }
}

let decided: { tier: StageTier; fixed: boolean } | null = null;

/** the tier for this device (decided once per visit) */
export function stageTier(): { tier: StageTier; fixed: boolean } {
  if (decided) return decided;
  const asked = new URLSearchParams(location.search).get("stage") as StageTier | null;
  if (asked && TIERS.includes(asked)) return (decided = { tier: asked, fixed: true });
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const memory = nav.deviceMemory ?? 8; // Safari doesn't say; its devices are not the weak ones
  const cores = nav.hardwareConcurrency || 4;
  const gpu = nav.connection?.saveData ? null : probeGpu();
  let tier: StageTier;
  if (!gpu || SOFTWARE_GPU.test(gpu.name) || memory <= 2 || cores <= 2) tier = "still";
  else if (WEAK_GPU.test(gpu.name) || memory <= 4 || gpu.maxTex < 4096) tier = "low";
  else tier = Math.min(innerWidth, innerHeight) < 700 ? "mid" : "high";
  return (decided = { tier, fixed: false });
}

/* ---------- keeping a loaded stage ---------- */
type Kept = { stage: Promise<Stage>; hooks: StageHooks; tier: Tier; away: boolean; timer?: ReturnType<typeof setTimeout> };
let kept: Kept | null = null;
let givenUp = false; // the stage was too slow on this device (stillFromNowOn)
const FORGET_AFTER = 10 * 60 * 1000;

const forget = (k: Kept) => {
  clearTimeout(k.timer);
  if (kept === k) kept = null;
  k.stage.then((st) => st.stop(), () => undefined);
};

/** the stage for this page: the one already loaded if there is one (reused = true), else a new one */
export function openStage(host: HTMLElement, tier: Tier, fixed: boolean, hooks: StageHooks): { stage: Promise<Stage>; reused: boolean } {
  if (kept && kept.tier === tier) {
    const k = kept;
    clearTimeout(k.timer);
    k.away = false;
    Object.assign(k.hooks, { progress: undefined, slow: undefined }, hooks); // this page hears from it now
    k.stage.then((st) => {
      if (!k.away) st.attach(host);
    }, () => undefined);
    return { stage: k.stage, reused: true };
  }
  if (kept) forget(kept);
  const shared: StageHooks = { ...hooks };
  const stage = import("./stage-scene").then(({ mountStage }) => mountStage(host, { still: false, tier, fixed, hooks: shared }));
  const k: Kept = { stage, hooks: shared, tier, away: false };
  kept = k;
  stage.then(
    (st) => {
      if (k.away) st.park(); // the visitor left while it was loading
    },
    () => {
      if (kept === k) kept = null;
    },
  );
  return { stage, reused: false };
}

/** the page is going: keep the stage for later (or let it go: the low tier, or one that was too slow) */
export function closeStage() {
  const k = kept;
  if (!k || k.away) return;
  k.away = true;
  k.hooks.progress = k.hooks.slow = undefined;
  if (k.tier === "low" || givenUp) {
    // once loaded, unless the visitor is back by then (a stage still loading is not built twice)
    k.stage.then(() => {
      if (k.away) forget(k);
    }, () => undefined);
    return;
  }
  k.stage.then((st) => st.park(), () => undefined);
  k.timer = setTimeout(() => forget(k), FORGET_AFTER);
}

/** drop it for good: it could not run here (the page shows the still pictures instead) */
export function dropStage() {
  if (kept) forget(kept);
}

/** Too slow here: the pictures for the rest of the visit, rather than the same slow start each time.
    The stage itself is let go by dropStage once the pictures are in, or when the page goes. */
export function stillFromNowOn() {
  givenUp = true;
  decided = { tier: "still", fixed: decided?.fixed ?? false };
}
