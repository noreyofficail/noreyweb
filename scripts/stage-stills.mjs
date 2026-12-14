// Renders the 3D stage's four held shots as the still tier's pictures (src/components/site/stage/stills.ts):
// public/stage/still-wide-0..3.webp (landscape screens), still-square-0..3.webp (4:3, up to 3:2) and
// still-tall-0..3.webp (portrait).
// Run it whenever the stage's look changes, against a running dev server, then bump STAGE_VERSION in
// src/components/site/stage/assets.ts so returning visitors get the new pictures.
//
//   node scripts/stage-stills.mjs [origin=http://127.0.0.1:3000] [chrome=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome]
//
// It drives headless Chrome (software GPU, so a render takes a minute or two) over the DevTools protocol.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const origin = process.argv[2] ?? "http://127.0.0.1:3000";
const chromePath = process.argv[3] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const outDir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "public", "stage");
/** the scroll at each held shot: the whole mic, her side of the grille, his side and the gold band, low and wide (mic-scene.ts KEYS) */
const AT = [0, 0.285, 0.6, 0.775];
const SHAPES = [
  { name: "wide", width: 1920, height: 1200, dpr: 1, mobile: false },
  { name: "square", width: 1440, height: 1080, dpr: 1, mobile: false },
  { name: "tall", width: 430, height: 932, dpr: 2, mobile: true },
];
/** everything over the set: the words, the bar, the camera monitor, the shade under the title */
const HIDE = ".lnav,.hero__copy,.hero__frame,.hero__shots,.hero__load,nextjs-portal{visibility:hidden!important}.hero__stage::after{display:none!important}";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9400 + Math.floor(Math.random() * 400);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "stage-stills-"));
const chrome = spawn(chromePath, ["--headless=new", "--hide-scrollbars", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const quit = (code) => {
  chrome.kill("SIGKILL");
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(code);
};
setTimeout(() => {
  console.error("timed out");
  quit(2);
}, 10 * 60 * 1000);

let targets = [];
for (let i = 0; i < 80 && !targets.some((t) => t.type === "page"); i++) {
  await sleep(250);
  targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []);
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m.result);
    pending.delete(m.id);
  }
};
const send = (method, params = {}) => new Promise((res) => {
  const i = ++id;
  pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const run = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;

await send("Page.enable");
await send("Runtime.enable");
for (const s of SHAPES) {
  await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: s.dpr, mobile: s.mobile });
  await send("Page.navigate", { url: `${origin}/?stage=high` });
  let live = false;
  for (let i = 0; i < 360 && !live; i++) {
    await sleep(500);
    live = await run("!!document.querySelector('.hero')?.classList.contains('hero--live')");
  }
  if (!live) {
    console.error(`the stage never came up (${s.name})`);
    quit(1);
  }
  await run(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(HIDE)} }))`);
  await sleep(6000); // the mic drops in when the stage first shows: its landing ripple dies out first
  for (let k = 0; k < AT.length; k++) {
    await run(`(() => { const h = document.querySelector('.hero'); scrollTo(0, h.getBoundingClientRect().top + scrollY + ${AT[k]} * (h.offsetHeight - innerHeight)); })()`);
    await sleep(3500); // the camera eases to the scroll; the shadows redraw every other frame
    const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 80 });
    const file = path.join(outDir, `still-${s.name}-${k}.webp`);
    fs.writeFileSync(file, Buffer.from(data, "base64"));
    console.log(`${path.relative(process.cwd(), file)}  ${Math.round(Buffer.from(data, "base64").length / 1024)} KB`);
  }
}
quit(0);
