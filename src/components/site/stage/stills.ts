/* The stage as pictures, for devices that can't draw it (engine.ts, the "still" tier) or that turned
   out too slow while it ran. The same mic, rendered at the scroll's four held shots (public/stage/
   still-wide-N.webp for landscape screens, still-square-N.webp (4:3) for those up to 3:2, where the wide
   ones would be cropped at the sides and the opening's rings meet the words, still-tall-N.webp for portrait; made by rendering the 3D
   stage with scripts/stage-stills.mjs), cross-faded where the camera would move, then the same fade
   into the page's ivory at the end.
   The first picture loads at once; the rest once the visitor starts to scroll. */
import { asset } from "./assets";

/** where each later picture fades in over the one before (the camera's moves between held shots) */
const FADES: [number, number][] = [[0.07, 0.24], [0.33, 0.55], [0.64, 0.78]];
/** the fade into the page at the end, as in mic-scene.ts */
const WHITE: [number, number] = [0.84, 0.98];
const COUNT = FADES.length + 1;

const ramp = (p: number, [a, b]: [number, number]) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const smooth = (x: number) => x * x * (3 - 2 * x);
/** a picture's sources: 4:3 (square-ish landscape), then wide */
const sourcesOf = (pic: HTMLElement) => [...pic.children].filter((c): c is HTMLSourceElement => c instanceof HTMLSourceElement);
const setWide = (pic: HTMLElement, i: number) => {
  const [square, wide] = sourcesOf(pic);
  square.srcset = asset(`still-square-${i}.webp`);
  wide.srcset = asset(`still-wide-${i}.webp`);
};

export type Stills = { setProgress(p: number): void; stop(): void; /** the first picture is in (rejects if it can't load) */ first: Promise<void> };

export function mountStills(host: HTMLElement): Stills {
  const box = document.createElement("div");
  box.className = "hero__stills";
  const layers: HTMLElement[] = [];
  const imgs: HTMLImageElement[] = [];
  for (let i = 0; i < COUNT; i++) {
    const pic = document.createElement("picture");
    const square = document.createElement("source");
    square.media = "(min-aspect-ratio: 1/1) and (max-aspect-ratio: 3/2)";
    const wide = document.createElement("source");
    wide.media = "(min-aspect-ratio: 1/1)";
    const img = document.createElement("img");
    img.alt = "";
    img.decoding = "async";
    pic.append(square, wide, img);
    if (i > 0) pic.style.opacity = "0";
    layers.push(pic);
    imgs.push(img);
    box.append(pic);
  }
  const white = document.createElement("i");
  white.className = "hero__stills-white";
  box.append(white);
  host.append(box);
  // the addresses only once in the page, so the browser picks between wide and tall just once
  setWide(layers[0], 0);
  imgs[0].src = asset("still-tall-0.webp");

  let rest = false;
  const loadRest = () => {
    rest = true;
    for (let i = 1; i < COUNT; i++) {
      setWide(layers[i], i);
      imgs[i].src = asset(`still-tall-${i}.webp`);
    }
  };
  // when the first picture is in (the page swaps the 3D for it then); fails if it can't be loaded
  const first = imgs[0].decode();
  first.catch(() => undefined); // handled by whoever waits on it

  return {
    first,
    setProgress(p: number) {
      if (!rest && p > 0.01) loadRest();
      for (let i = 1; i < COUNT; i++) layers[i].style.opacity = ramp(p, FADES[i - 1]).toFixed(3);
      white.style.opacity = smooth(ramp(p, WHITE)).toFixed(3);
    },
    stop() {
      box.remove();
    },
  };
}
