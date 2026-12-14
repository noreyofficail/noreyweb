/* Headlines that type themselves in: the hero's at once, each section's title as it comes into view
   (reveal in site.ts). The letters appear one at a time behind a gold caret (site.css .type__c).
   Screen readers get the words whole from the headline's label (a title that is not a heading: from a copy
   only they get); the typed letters are hidden from them
   (and, for a heading, the only copy of the text, so copying and find-in-page see it once). The letters take their
   space from the start (only their opacity changes), so nothing on the page moves. */
import type { Scope } from "./scope";

/** Splits a headline into letters, once (a page kept by Next while away is not split again), and
    returns them. Words stay together: the letters are inline, so lines break only at the spaces. */
export function splitForTyping(el: HTMLElement): HTMLElement[] {
  if (el.dataset.typed !== undefined) return [...el.querySelectorAll<HTMLElement>(".type__c")];
  const shown = document.createElement("span");
  shown.setAttribute("aria-hidden", "true");
  const letters: HTMLElement[] = [];
  const copy = (from: Node, into: Node) => {
    for (const n of [...from.childNodes]) {
      if (n.nodeType === Node.TEXT_NODE) {
        for (const part of (n.textContent ?? "").split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            into.appendChild(document.createTextNode(part));
            continue;
          }
          const word = document.createElement("span");
          word.className = "type__w";
          for (const ch of Array.from(part)) {
            const c = document.createElement("span");
            c.className = "type__c";
            c.textContent = ch;
            word.appendChild(c);
            letters.push(c);
          }
          into.appendChild(word);
        }
      } else if (n instanceof HTMLElement) {
        const shell = n.cloneNode(false) as HTMLElement; // the italic gold word keeps its class
        into.appendChild(shell);
        copy(n, shell);
      }
    }
  };
  copy(el, shown);
  const words = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  if (/^H[1-6]$/.test(el.tagName)) {
    el.setAttribute("aria-label", words);
    el.replaceChildren(shown);
  } else if (el.closest("[aria-hidden='true']")) {
    el.replaceChildren(shown); // hidden from screen readers anyway: no copy for them (find-in-page sees it once)
  } else {
    // a label is not read on a plain paragraph: there the words go in a copy only screen readers get
    const said = document.createElement("span");
    said.className = "sr-only";
    said.textContent = words;
    el.replaceChildren(said, shown);
  }
  el.dataset.typed = "";
  return letters;
}

/** Types the letters in over about `total` ms (each letter 22–60 ms), the caret on the newest one;
    it blinks on the last for a moment, then goes. Letters already typed are left as they are. */
export function typeOut(s: Scope, letters: HTMLElement[], total = 950) {
  if (!letters.length || letters[letters.length - 1].classList.contains("on")) return;
  const each = Math.min(60, Math.max(22, total / letters.length));
  let i = 0;
  const step = () => {
    letters[i - 1]?.classList.remove("is-at");
    if (i >= letters.length) {
      const last = letters[letters.length - 1];
      last.classList.add("is-at");
      s.timeout(() => last.classList.remove("is-at"), 1500);
      return;
    }
    letters[i].classList.add("on", "is-at");
    // a hand on the keys: a little slower after a space or at the start of the accent word
    const next = letters[i + 1];
    const pause = next && next.parentElement !== letters[i].parentElement ? each * 1.8 : each;
    i++;
    s.timeout(step, pause);
  };
  step();
}
