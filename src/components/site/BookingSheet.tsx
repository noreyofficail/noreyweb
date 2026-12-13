"use client";
/* "Check your date": a five-step sheet that saves a booking request.
   Any element with data-book opens it (data-book="hubii" preselects a package, data-role="Planner"
   preselects the role). /?book=hubii or /?book=planner opens it on arrival. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Mark } from "./parts";
import { CLOSE_MENU } from "./dom/site";
import { addMonths, MONTHS_AHEAD } from "@/lib/dates";

type Pack = { slug: string; name: string; price: string; line: string };
type Role = "Couple" | "Family" | "Planner";
const STAGES = ["date", "pack", "wedding", "you", "review", "done"] as const;
const HELP = "help";

const TZ = "Africa/Addis_Ababa";
const todayISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const longDate = (s: string) => parse(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
/** A number pasted from WhatsApp or contacts: invisible direction marks dropped, dashes made plain (as the server does). */
const tidyPhone = (p: string) => p.replace(/\p{Cf}/gu, "").replace(/[\u2010-\u2015\u2212]/g, "-");
const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;

export function BookingSheet({ packages, whatsapp, doneMessage }: { packages: Pack[]; whatsapp: string; doneMessage: string }) {
  const today = useMemo(() => todayISO(), []);
  const lastDay = useMemo(() => addMonths(today, MONTHS_AHEAD), [today]); // same limit as the server
  const [ty, tm] = today.split("-").map(Number);
  const firstView = { y: ty, m: tm - 1 };

  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState(0);
  const [dir, setDir] = useState(1);
  const [date, setDate] = useState<string | null>(null);
  const [tbd, setTbd] = useState(false);
  const [pack, setPack] = useState<string | null>(null);
  const [role, setRole] = useState<Role>("Couple");
  const [venue, setVenue] = useState("");
  const [city, setCity] = useState("Addis Ababa");
  const [who, setWho] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: people never see or fill this
  const [view, setView] = useState(firstView);
  const [unavailable, setUnavailable] = useState<Record<string, string[]>>({});
  const [failedMonths, setFailedMonths] = useState<Record<string, true>>({});
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [ref, setRef] = useState("");

  const sheetRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const touchY = useRef<number | null>(null);
  const name_ = STAGES[stage];

  /* ---------- availability for the month on screen ---------- */
  const vKey = monthKey(view.y, view.m);
  useEffect(() => {
    if (!open || unavailable[vKey] || failedMonths[vKey]) return;
    const ac = new AbortController();
    fetch(`/api/availability?month=${vKey}`, { signal: ac.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: { unavailable: string[] }) => setUnavailable((u) => ({ ...u, [vKey]: j.unavailable })))
      .catch((e) => {
        if (ac.signal.aborted) return;
        console.warn("availability", e);
        setFailedMonths((f) => ({ ...f, [vKey]: true }));
      });
    return () => ac.abort();
  }, [open, vKey, unavailable, failedMonths]);
  const calStatus = failedMonths[vKey]
    ? "We couldn't check this month just now. You can still send your request and we'll confirm."
    : open && !unavailable[vKey]
      ? "Checking dates…"
      : "";

  const taken = useMemo(() => new Set(unavailable[vKey] ?? []), [unavailable, vKey]);

  /* ---------- validation ---------- */
  // The same characters the server accepts (backend bookingInput.phone).
  const phoneBad = !/^[+\d\s().-]*$/.test(phone.trim());
  const valid = (() => {
    switch (name_) {
      case "date": return !!date || tbd;
      case "pack": return !!pack;
      case "you": return name.trim().length > 1 && phone.replace(/\D/g, "").length >= 9 && !phoneBad;
      default: return true;
    }
  })();

  const packName = pack === HELP ? "Help me choose" : (packages.find((p) => p.slug === pack)?.name ?? "");
  const summary: [string, string][] = [
    ["Date", tbd || !date ? "Not set yet" : longDate(date)],
    ["Package", packName],
    ["Venue", venue.trim() || "Not booked yet"],
    ["City", city.trim() || "—"],
    ["Name", name.trim()],
    ["Phone", phone.trim()],
    ["I am", role],
  ];
  const waText =
    "Hello Norey, I would like to check a date.\n" +
    summary.map(([k, v]) => `${k}: ${v}`).join("\n") +
    (who.trim() ? `\nWho should sit down: ${who.trim()}` : "");
  const waHref = `https://wa.me/${whatsapp}?text=${encodeURIComponent(waText)}`;

  /* ---------- open / close ---------- */
  const visibleToggle = () =>
    [...document.querySelectorAll<HTMLElement>(".lnav__menu")].find((b) => b.getClientRects().length && b.getBoundingClientRect().bottom > 0) ?? null;

  const reset = useCallback(() => {
    setStage(0); setDate(null); setTbd(false); setPack(null); setRole("Couple");
    setVenue(""); setCity("Addis Ababa"); setWho(""); setName(""); setPhone(""); setWebsite("");
    setView(firstView); setError(""); setRef("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSheet = useCallback((opts: { pack?: string | null; role?: Role }) => {
    let lf = document.activeElement as HTMLElement | null;
    // Opened from inside the menu: that button is about to hide, so focus returns to the menu toggle.
    if (lf?.closest("#menu")) lf = visibleToggle();
    lastFocus.current = lf;
    document.dispatchEvent(new Event(CLOSE_MENU));
    if (STAGES[stage] === "done") reset();
    setRole(opts.role ?? "Couple");
    if (opts.pack) setPack(opts.pack);
    setError("");
    setOpen(true);
  }, [reset, stage]);

  const closeSheet = useCallback(() => {
    setOpen(false);
    if (STAGES[stage] === "done") reset();
    lastFocus.current?.focus({ preventScroll: true });
  }, [reset, stage]);

  useEffect(() => {
    document.body.classList.toggle("no-scroll", open || document.body.classList.contains("menu-open"));
  }, [open]);

  // Any [data-book] element on the page opens the sheet.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element).closest<HTMLElement>("[data-book]");
      if (!b || b.closest("#sheet")) return;
      // Cmd/Ctrl/Shift-click or a middle click on a booking link keeps its own meaning (WhatsApp in a new tab).
      if (b.tagName === "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
      e.preventDefault();
      const want = (b.dataset.book || "").toLowerCase();
      openSheet({ pack: packages.some((p) => p.slug === want) ? want : null, role: b.dataset.role === "Planner" ? "Planner" : undefined });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [openSheet, packages]);

  // Package pages link here as /?book=hubii (or ?book=planner); any letter case works (review r11 #9).
  const deepLinked = useRef(false);
  // It counts as handled only once the sheet has opened: if the effect is cleaned up and run again
  // first (React's development double run, or a prop change), the next run still sees the link.
  useEffect(() => {
    if (deepLinked.current) return;
    const want = new URLSearchParams(location.search).get("book")?.toLowerCase();
    const match = want ? packages.find((p) => p.slug === want || p.name.toLowerCase() === want) : undefined;
    if (!want || (!match && want !== "planner")) {
      deepLinked.current = true;
      return;
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => {
      deepLinked.current = true;
      history.replaceState(null, "", location.pathname + location.hash);
      openSheet({ pack: match?.slug ?? null, role: want === "planner" ? "Planner" : undefined });
    }, reduce ? 0 : 700);
    return () => clearTimeout(t);
  }, [openSheet, packages]);

  // Move focus to each step's heading so screen readers announce it.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => sheetRef.current?.querySelector<HTMLElement>(`.stage[data-stage="${name_}"] h2`)?.focus({ preventScroll: true }), 30);
    const body = sheetRef.current?.querySelector(".sheet__body");
    if (body) body.scrollTop = 0;
    return () => clearTimeout(t);
  }, [open, name_]);

  // Keyboard: Tab stays inside the sheet; Escape closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeSheet();
      if (e.key !== "Tab" || !panelRef.current) return;
      const list = [...panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
        (el) => el.offsetParent !== null,
      );
      if (!list.length) return;
      const i = list.indexOf(document.activeElement as HTMLElement);
      // Focus on a step heading (not in the list): let Tab move on naturally to the next control.
      if (i < 0 && panelRef.current.contains(document.activeElement)) return;
      if (i < 0) { e.preventDefault(); list[0].focus(); }
      else if (e.shiftKey && i === 0) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeSheet]);

  /* ---------- moving between steps ---------- */
  const go = (to: number, d = 1) => { setDir(d); setStage(to); };

  const submit = async () => {
    setSending(true);
    setError("");
    try {
      const r = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // A weak mobile connection must not leave "Sending…" forever. Older phones lack AbortSignal.timeout.
        signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(30_000) : undefined,
        body: JSON.stringify({
          date: tbd ? null : date,
          package: pack === HELP ? null : pack,
          venue, city, who, name, phone, website,
          role: role.toLowerCase(),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 201) { setRef(j.ref ?? ""); go(5); return; }
      if (r.status === 409) {
        // Someone else's wedding was confirmed for that day while this sheet was open.
        setUnavailable((u) => { const n = { ...u }; delete n[vKey]; return n; });
        setDate(null);
        setError("That day has just been booked. Please pick another date, or tick “We haven't set a date yet”.");
        go(0, -1);
        return;
      }
      if (r.status === 429) setError("Too many requests from this connection. Please try again in a little while, or send it on WhatsApp.");
      else setError(j.message || "Your request didn't go through. Please check the details, or send it on WhatsApp instead.");
    } catch (e) {
      // Timed out: the request may still have arrived, so don't suggest sending it twice.
      // Chrome before 124 reports the timeout as "AbortError"; nothing else aborts this request.
      if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError"))
        setError("Your connection is very slow and we didn't get an answer. Your request may have arrived: please send it on WhatsApp too, so we're sure to see it.");
      else setError("You seem to be offline. Your request wasn't sent. Try again, or send it on WhatsApp instead.");
    } finally {
      setSending(false);
    }
  };

  const onNext = () => {
    if (name_ === "done") return closeSheet();
    if (!valid || sending) return;
    if (name_ === "review") return void submit();
    setError("");
    go(stage + 1);
  };

  /* ---------- calendar ---------- */
  const lead = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const atFirst = view.y === firstView.y && view.m === firstView.m;
  const monthsOut = (view.y - firstView.y) * 12 + (view.m - firstView.m);
  const atLast = monthsOut >= MONTHS_AHEAD;
  const shift = (n: number) => setView((v) => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  const first = name.trim().split(/\s+/)[0] ?? "";

  return (
    <div className={`sheet${open ? " is-open" : ""}`} id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" aria-hidden={!open} ref={sheetRef}>
      <div className="sheet__scrim" onClick={closeSheet} />
      <div className="sheet__panel" ref={panelRef}>
        <div className="sheet__grab" aria-hidden="true" />
        <div
          className="sheet__top"
          onTouchStart={(e) => { touchY.current = e.touches[0].clientY; }}
          onTouchEnd={(e) => { if (touchY.current !== null && e.changedTouches[0].clientY - touchY.current > 70) closeSheet(); touchY.current = null; }}
        >
          <button className={`sheet__btn sheet__back${stage > 0 && name_ !== "done" ? " is-on" : ""}`} type="button" aria-label="Back" onClick={() => stage > 0 && go(stage - 1, -1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg>
          </button>
          <div className="sheet__bar" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= Math.min(stage, 4) ? "on" : undefined} />)}
          </div>
          <button className="sheet__btn" type="button" aria-label="Close" onClick={closeSheet}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
          </button>
        </div>

        <div className="sheet__body">
          <h2 className="sr-only" id="sheet-title">Check your date</h2>

          <section className={`stage${name_ === "date" ? " is-on" : ""}${name_ === "date" && dir < 0 ? " back" : ""}`} data-stage="date">
            <h2 tabIndex={-1}>When is the wedding?</h2>
            <p className="hint">Pick the day and we&apos;ll check it&apos;s free.</p>
            {error && name_ === "date" && <p className="sheet__error" role="alert">{error}</p>}
            <div className="cal">
              <div className="cal__head">
                <button className="sheet__btn" type="button" aria-label="Previous month" disabled={atFirst} onClick={() => shift(-1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg>
                </button>
                <b className="cal__month" aria-live="polite">{new Date(view.y, view.m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
                <button className="sheet__btn" type="button" aria-label="Next month" disabled={atLast} onClick={() => shift(1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>
                </button>
              </div>
              <div className="cal__grid">
                {["M", "T", "W", "T", "F", "S", "S"].map((l, i) => <span className="cal__dow" key={`h${i}`} aria-hidden="true">{l}</span>)}
                {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
                {Array.from({ length: days }, (_, i) => {
                  const d = i + 1;
                  const day = iso(view.y, view.m, d);
                  const past = day <= today || day > lastDay; // same-day bookings are not offered
                  const booked = !past && taken.has(day);
                  const sel = date === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      className={`cal__d${booked ? " is-booked" : ""}${sel ? " is-sel" : ""}`}
                      disabled={past || booked || tbd}
                      aria-label={longDate(day) + (booked ? ", booked" : "")}
                      aria-pressed={sel || undefined}
                      onClick={() => { setDate(day); setError(""); }}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
              <p className="cal__legend"><span><i className="dot dot--sel" />Your day</span><span><i className="dot dot--booked" />Booked</span></p>
              <p className="cal__status" aria-live="polite">{calStatus}</p>
            </div>
            <label className="check">
              <input type="checkbox" checked={tbd} onChange={(e) => { setTbd(e.target.checked); if (e.target.checked) setDate(null); }} /> We haven&apos;t set a date yet
            </label>
          </section>

          <section className={`stage${name_ === "pack" ? " is-on" : ""}${name_ === "pack" && dir < 0 ? " back" : ""}`} data-stage="pack">
            <h2 tabIndex={-1}>Choose a package.</h2>
            <p className="hint">You can change it later.</p>
            {packages.map((p) => (
              <button key={p.slug} className="opt" type="button" aria-pressed={pack === p.slug} onClick={() => setPack(p.slug)}>
                <span><b>{p.name}</b><span>{p.line}</span></span><em>{p.price}</em>
              </button>
            ))}
            <button className="opt" type="button" aria-pressed={pack === HELP} onClick={() => setPack(HELP)}>
              <span><b>Help me choose</b><span>We&apos;ll suggest one on a short call</span></span>
            </button>
          </section>

          <section className={`stage${name_ === "wedding" ? " is-on" : ""}${name_ === "wedding" && dir < 0 ? " back" : ""}`} data-stage="wedding">
            <h2 tabIndex={-1}>Tell us about the day.</h2>
            <p className="hint">Rough answers are fine.</p>
            <label className="field"><span>Venue</span><input type="text" value={venue} maxLength={160} onChange={(e) => setVenue(e.target.value)} placeholder="Not booked yet? Leave it empty" autoComplete="off" /></label>
            <label className="field"><span>City</span><input type="text" value={city} maxLength={80} onChange={(e) => setCity(e.target.value)} /></label>
            <label className="field"><span>Who should sit down?</span><textarea rows={3} value={who} maxLength={1000} onChange={(e) => setWho(e.target.value)} placeholder="Her sister Meron, his best friend Abel…" /></label>
          </section>

          <section className={`stage${name_ === "you" ? " is-on" : ""}${name_ === "you" && dir < 0 ? " back" : ""}`} data-stage="you">
            <h2 tabIndex={-1}>How can we reach you?</h2>
            <p className="hint">We reply on WhatsApp or by phone.</p>
            <div className="chips" role="group" aria-label="I am">
              {(["Couple", "Family", "Planner"] as Role[]).map((r) => (
                <button key={r} className="chip" type="button" aria-pressed={role === r} onClick={() => setRole(r)}>{r}</button>
              ))}
            </div>
            <label className="field"><span>Your name</span><input type="text" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
            <label className="field"><span>Phone or WhatsApp</span><input type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(tidyPhone(e.target.value))} inputMode="tel" autoComplete="tel" placeholder="+251 9…" aria-invalid={phoneBad || undefined} aria-describedby={phoneBad ? "phone-bad" : undefined} /></label>
            {phoneBad && <p className="hint" id="phone-bad" role="alert">Use digits only, for example +251 9…</p>}
            <label className="hp" aria-hidden="true">Leave empty<input type="text" name="nr-trap" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          </section>

          <section className={`stage${name_ === "review" ? " is-on" : ""}${name_ === "review" && dir < 0 ? " back" : ""}`} data-stage="review">
            <h2 tabIndex={-1}>Ready to send.</h2>
            <p className="hint">Check the details, then send your request.</p>
            <dl className="summary">
              {summary.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
            {error && name_ === "review" && <p className="sheet__error" role="alert">{error}</p>}
            <a className="textlink wa" href={waHref} target="_blank" rel="noopener">Send on WhatsApp instead</a>
          </section>

          <section className={`stage done${name_ === "done" ? " is-on" : ""}`} data-stage="done">
            <span className={`done__mark${name_ === "done" ? " is-on" : ""}`} data-mark="" data-draw=""><Mark /></span>
            <h2 tabIndex={-1}>Request sent.</h2>
            <p className="hint done__msg">Thank you{first ? `, ${first}` : ""}. {doneMessage}</p>
            {ref && <p className="done__note">Your reference: <span className="done__ref">{ref}</span></p>}
          </section>
        </div>
        <div className="sheet__foot">
          <button className="pill pill--dark sheet__next" type="button" disabled={!valid || sending} onClick={onNext} aria-busy={sending || undefined}>
            {name_ === "review" ? (sending ? "Sending…" : "Send request") : name_ === "done" ? "Close" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
