/* Everything a page script sets up (listeners, observers, timers, animation frames) is
   registered here, so it can all be removed at once when React unmounts the page. */
export type Scope = ReturnType<typeof createScope>;

export function createScope() {
  const ac = new AbortController();
  const observers: IntersectionObserver[] = [];
  const timeouts = new Set<number>();
  const intervals = new Set<number>();
  const frames = new Set<number>();

  return {
    signal: ac.signal,
    on<K extends keyof WindowEventMap>(target: EventTarget, type: K | string, fn: (e: never) => void, opts: AddEventListenerOptions = {}) {
      target.addEventListener(type, fn as EventListener, { ...opts, signal: ac.signal });
    },
    io(cb: IntersectionObserverCallback, opts?: IntersectionObserverInit) {
      const o = new IntersectionObserver(cb, opts);
      observers.push(o);
      return o;
    },
    timeout(fn: () => void, ms: number) {
      const id = window.setTimeout(() => {
        timeouts.delete(id);
        fn();
      }, ms);
      timeouts.add(id);
      return id;
    },
    clearTimeout(id: number | null) {
      if (id === null) return;
      window.clearTimeout(id);
      timeouts.delete(id);
    },
    interval(fn: () => void, ms: number) {
      const id = window.setInterval(fn, ms);
      intervals.add(id);
      return id;
    },
    clearInterval(id: number | null) {
      if (id === null) return;
      window.clearInterval(id);
      intervals.delete(id);
    },
    raf(fn: FrameRequestCallback) {
      const id = requestAnimationFrame((t) => {
        frames.delete(id);
        fn(t);
      });
      frames.add(id);
      return id;
    },
    dispose() {
      ac.abort();
      observers.forEach((o) => o.disconnect());
      timeouts.forEach((id) => window.clearTimeout(id));
      intervals.forEach((id) => window.clearInterval(id));
      frames.forEach((id) => cancelAnimationFrame(id));
    },
  };
}

export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const prefersReduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const sceneProgress = (el: Element) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / (r.height - innerHeight));
};

export const focusables = (scope: ParentNode) =>
  $$<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', scope).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );

/** Tab and Shift+Tab move through `list` in order and wrap at both ends, whatever the DOM order (review r11 #1). */
export const cycleTab = (list: HTMLElement[], e: KeyboardEvent) => {
  const n = list.length;
  if (!n) return;
  e.preventDefault();
  const i = list.indexOf(document.activeElement as HTMLElement);
  const next = i < 0 ? (e.shiftKey ? n - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + n) % n;
  list[next].focus();
};
