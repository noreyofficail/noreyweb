/* The wedding seen through the ring at the end of the opening scene (site.css .hero__thru): when each part
   happens, as a share of the pinned scroll. The 3D stage (mic-scene.ts) applies these to where its camera
   has got to, so the picture stays with the ring; without the 3D (the stills) home.ts applies them to the
   scroll itself. Matches the ring's keys in mic-scene.ts (it stops spinning and faces the camera at .865,
   the camera goes through it at about .93, and stays from .94). */

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x: number) => x * x * (3 - 2 * x);

export type ThruVars = {
  /** the picture shown in the ring's opening (0..1) */
  thru: number;
  /** without the 3D: how far a circle in the middle has opened (0..1); the picture comes forward with it */
  iris: number;
  /** the flash of gold light going through the ring (0..1..0) */
  flash: number;
  /** the picture settling into the strip (0..1) */
  st: number;
  /** past the ring: the whole screen is the picture */
  open: boolean;
};

export function thruAt(p: number): ThruVars {
  return {
    thru: clamp01((p - 0.868) / 0.012),
    iris: ease(clamp01((p - 0.868) / 0.07)),
    flash: Math.max(0, 1 - Math.abs(p - 0.93) / 0.014),
    st: ease(clamp01((p - 0.945) / 0.03)),
    open: p >= 0.94,
  };
}

/** when the photos are fetched: well before the ring, never at page load */
export const THRU_LOAD_AT = 0.5;
