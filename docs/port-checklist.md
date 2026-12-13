# Porting the design to the real site — checklist

Source design: `~/Desktop/yuti/design/concept/` (index.html, gubala/hubii/labata.html,
style.css, package.css, site.js, app.js, package.js, build_pages.py).

The third design review (r11) found the issues below. They were never fixed in the static
concept. Each one must be fixed in the Next.js build and ticked off here once verified.
All 14 verified on the production build on 7 Dec 2026 (headless Chrome, scripted checks).

- [x] 1. Menu Tab trap breaks when the page is scrolled (the chevron comes after `#menu` in
      DOM order). Always `preventDefault` on Tab and cycle `list[(i ± 1 + n) % n]`.
      ✓ 0 of 25 Tab presses left the menu on a scrolled phone page (7 Dec, production build).
- [x] 2. Package page stats row overflows at 900–930 px. Use `repeat(3, minmax(0, 1fr))`
      and `clamp(60px, 7.6vw, 88px)` for the numbers.
      ✓ No overflow of the stats row or the page at 900, 915 and 930 px.
- [x] 3. Folded footer columns: links stay focusable while hidden, and without JS they can't
      be opened. Fold only when JS runs; hide folded lists with `visibility`/`inert`.
      ✓ Phone with JS: folded lists are visibility:hidden. Without JS: all lists visible (screenshots).
- [x] 4. Desktop footer: the column buttons are still keyboard-active with a wrong
      `aria-expanded`. Render headings, not buttons, at ≥ 900 px.
      ✓ At 1280 px: column buttons display:none, headings shown, lists visible.
- [x] 5. Package page hero drawing animates while off-screen; start it with an
      IntersectionObserver. Cap the name size on short screens.
      ✓ Rig not animating at the top of a 600 px-high window (is-on false), on when in view; name capped at 30vh (180 px).
- [x] 6. Sticky bar shows a grey band (#454545) at scroll 0 on package pages. Put a black
      background behind it.
      ✓ main background is rgb(0,0,0).
- [x] 7. Without JS the camera-layout drawings are empty. Render the SVG on the server.
      ✓ Without JS the four camera drawings have 13–30 elements each and show in the screenshot.
- [x] 8. Bar tone is wrong over the black Hubii card (add `data-dark`), and the centre probe
      can land in a gap between tiles.
      ✓ The Hubii card carries data-dark (1 element). The bar now samples three points instead of
        one (src/components/site/dom/site.ts); that part is in the code but was not tested on its own.
- [x] 9. `?book=hubii` (lowercase) is ignored, and `?book=` is left in the URL.
      ✓ ?book=HUBII opens the sheet with Hubii chosen; the address loses ?book=.
- [x] 10. Home footer "planner" link reloads the page; use a button that opens the sheet.
      ✓ Home footer item is a button with data-book (planner role).
- [x] 11. Count-up numbers read "0" to screen readers; give them the real value.
      ✓ Stat labels read "3 cameras", "up to 120 min", "60–90 min".
- [x] 12. Focus is lost when the window is widened while the menu is open.
      ✓ Focus lands on the bar title after widening, including when the browser had already dropped focus (fixed 7 Dec).
- [x] 13. Minor: add a favicon; keep the phone number on one line (`white-space: nowrap`).
      ✓ Favicon present; both phone links white-space: nowrap.
- [x] 14. Booking sheet text said Labata is an "up to 1½ hour episode"; the fact is
      1–1½ hours. (Now built from the package facts, so it cannot drift again.)
      ✓ Sheet shows Labata as "1–1½ hours" ("Up to 1½ hours" is Hubii's recording time).

Also carried over from the design (already decided, keep):

- One breakpoint at 900 px, mobile first.
- Reduced motion and no-JS share the same static rules.
- Only one headless Chrome at a time when screenshot testing (parallel runs throttle
  animation frames and produce blank screenshots that look like bugs).
- The booking calendar's "Booked (sample)" legend becomes real: unavailable days come from
  the database (blocked days + confirmed bookings).
- "Design preview: nothing was actually sent" disappears; the request is really saved.
