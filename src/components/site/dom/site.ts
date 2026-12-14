/* Behaviour shared by every public page: opening, menu, bar colour, footer, reveals. */
import { $, $$, cycleTab, focusables, prefersReduced, type Scope } from "./scope";
import { splitForTyping, typeOut } from "./type";

export const CLOSE_MENU = "norey:close-menu";

export function initSite(s: Scope) {
  const body = document.body;
  const reduce = prefersReduced();

  /* ---------- logo marks that draw themselves when they come into view ---------- */
  const drawIO = s.io(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("is-on");
        drawIO.unobserve(e.target);
      }
    }),
    { threshold: 0.6 },
  );
  $$(".final__mark").forEach((el) => drawIO.observe(el));

  /* ---------- opening sequence ---------- */
  const start = () => body.classList.add("is-ready");
  if (reduce) start();
  else
    Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => s.timeout(() => r(null), 900))]).then(() => {
      if (!s.signal.aborted) s.timeout(start, 80);
    });

  /* ---------- menu: the bar's menu button opens it ---------- */
  const menuEl = $("#menu");
  const toggles = $$<HTMLButtonElement>(".lnav__menu");
  const visibleToggle = () => toggles.find((b) => b.getClientRects().length && b.getBoundingClientRect().bottom > 0) || toggles[0];
  const isMenuOpen = () => body.classList.contains("menu-open");
  const sheetOpen = () => !!$(".sheet.is-open");
  const setMenu = (open: boolean, restore = true) => {
    if (!menuEl || open === isMenuOpen()) return;
    body.classList.toggle("menu-open", open);
    body.classList.toggle("no-scroll", open);
    toggles.forEach((b) => {
      b.setAttribute("aria-expanded", String(open));
      b.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    if (open)
      s.timeout(() => {
        const f = focusables(menuEl)[0];
        if (f) f.focus({ preventScroll: true });
      }, 60);
    else if (restore && menuEl.contains(document.activeElement)) visibleToggle()?.focus({ preventScroll: true });
  };
  toggles.forEach((b) => s.on(b, "click", () => setMenu(!isMenuOpen())));
  // Any link closes it; so do the booking sheet opening and a hash change.
  s.on(document, "click", (e: MouseEvent) => {
    if (isMenuOpen() && (e.target as Element).closest("a[href]")) setMenu(false, false);
  });
  s.on(document, CLOSE_MENU, () => setMenu(false, false));
  s.on(window, "hashchange", () => setMenu(false, false));
  // Growing past the phone layout hides the menu and its toggles; keep keyboard focus on the page (review r11 #12).
  s.on(matchMedia("(min-width: 900px)"), "change", (e: MediaQueryListEvent) => {
    if (!e.matches || !isMenuOpen()) return;
    // The browser may already have dropped focus from the now-hidden menu to <body>; count that too.
    const a = document.activeElement;
    const hadFocus = !a || a === body || !!menuEl?.contains(a) || toggles.includes(a as HTMLButtonElement);
    setMenu(false, false);
    if (hadFocus) $(".lnav__title")?.focus({ preventScroll: true });
  });
  s.on(window, "keydown", (e: KeyboardEvent) => {
    if (!isMenuOpen() || sheetOpen() || !menuEl) return;
    if (e.key === "Tab") cycleTab([visibleToggle(), ...focusables(menuEl)].filter(Boolean) as HTMLElement[], e);
    else if (e.key === "Escape") setMenu(false);
  });

  /* ---------- sticky bar: light over light sections, dark over dark ones ---------- */
  const lnav = $(".lnav");
  // null = cannot tell: during a page-to-page morph only <html> is under the bar.
  const isDarkAt = (x: number, y: number): boolean | null => {
    const under = document.elementsFromPoint(x, y).find((el) => !el.closest(".lnav, .menu"));
    if (!under || under === document.documentElement || under === body) return null;
    return !!under.closest(".tile--dark, [data-dark]") || !under.closest("[data-light]");
  };
  let retries = 0;
  const barTone = () => {
    if (!lnav) return;
    const y = lnav.getBoundingClientRect().bottom + 2;
    // Three probes, so a gap between tiles cannot flip the bar on its own (review r11 #8).
    const probes = [0.25, 0.5, 0.75].map((f) => isDarkAt(innerWidth * f, y));
    if (probes.filter((v) => v !== null).length < 2) {
      // Keep the tone the stylesheet chose and look again next frame (for up to about 3 s).
      if (retries++ < 180) s.raf(barTone);
      return;
    }
    retries = 0;
    const dark = probes.filter((v) => v === true).length >= 2;
    body.classList.toggle("nav-light", !dark);
    body.classList.add("tone-set");
  };
  let tick = false;
  const onScroll = () => {
    if (!tick) {
      tick = true;
      s.raf(() => {
        tick = false;
        barTone();
      });
    }
  };
  s.on(window, "scroll", onScroll, { passive: true });
  s.on(window, "resize", onScroll);
  barTone();

  /* ---------- footer: columns fold on phones ---------- */
  $$(".foot__fold").forEach((b) =>
    s.on(b, "click", () => {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(open));
      b.closest(".foot__col")?.classList.toggle("is-open", open);
    }),
  );

  return { setMenu, visibleToggle, onScroll };
}

/** headlines that type themselves in as they arrive (type.ts), where motion is allowed */
const TYPED = ".sec-title, .final h2";

/** Headings and blocks rise in as they arrive; section titles type themselves in. */
export function reveal(s: Scope, sel: string) {
  const typing = new Map<Element, HTMLElement[]>();
  const motion = !prefersReduced();
  $$(sel).forEach((el) => {
    el.setAttribute("data-reveal", "");
    if (motion && el.matches(TYPED)) typing.set(el, splitForTyping(el));
    const sibs = [...(el.parentElement?.children ?? [])].filter((c) => c.matches(sel));
    el.style.setProperty("--rd", (Math.min(sibs.indexOf(el), 6) * 0.08).toFixed(2) + "s");
  });
  const io = s.io(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        const letters = typing.get(e.target);
        if (letters) typeOut(s, letters);
        io.unobserve(e.target);
      }
    }),
    { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
  );
  $$("[data-reveal]").forEach((el) => io.observe(el));
}
