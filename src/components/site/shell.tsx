/* The frame every white public page shares: one bar, the phone menu, the footer and the booking sheet. */
import { birr, bookingLine } from "@/lib/packages";
import type { SiteData } from "@/lib/site-data";
import { BookingSheet } from "./BookingSheet";
import { BookLink } from "./book-link";
import { HomeBehaviour } from "./behaviour";
import { Footer, SiteMenu, SiteNav } from "./chrome";

/** `title` names a page that shows one part of the site; screen readers get it as the page heading.
    `light` is false for a page that opens on a dark section (the bar then starts dark). */
export function SiteShell({ d, current, crumbs, title, light = true, children }: { d: SiteData; current: string; crumbs: string[]; title?: string; light?: boolean; children: React.ReactNode }) {
  const c = d.content;
  return (
    <>
      <SiteNav current={current} cta={<BookLink className="pill pill--gold pill--xs" whatsapp={c.contact.whatsapp}>Check your date</BookLink>} />
      <SiteMenu current={current} cta={<button className="pill pill--gold" type="button" data-book="">Check your date</button>} />
      <main id="main" className={light ? "is-light" : undefined}>
        {title && <h1 className="sr-only">{title}</h1>}
        {children}
      </main>
      <Footer home="" crumbs={crumbs} content={c} packages={d.packages} />
      <BookingSheet
        packages={d.packages.map((p) => ({ slug: p.slug, name: p.name, price: birr(p.priceBirr), line: bookingLine(p) }))}
        whatsapp={c.contact.whatsapp}
        doneMessage={c.booking.doneMessage}
      />
      <HomeBehaviour />
    </>
  );
}
