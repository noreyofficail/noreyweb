/* The bar, the phone menu and the footer, shared by every public page. */
import Link from "next/link";
import type { AllContent } from "@/lib/content";
import { formatPhone } from "@/lib/content";
import type { SitePackage } from "@/lib/site-data";
import { BookLink } from "./book-link";

/** Norey's logo mark, a 400 px PNG drawn at the size of its box (the name beside it says what it is). */
function LogoImg({ src, className }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small fixed file in public/, already its final size
  return <img className={className} src={src} alt="" width={400} height={400} decoding="async" />;
}

/** Each part of the site has its own page. */
export const PAGES: [string, string][] = [
  ["/who-sits-down", "Who sits down"],
  ["/how-it-works", "How it works"],
  ["/packages", "Packages"],
  ["/planners", "For planners"],
  ["/questions", "Questions"],
];

const isCurrent = (href: string, current: string) => current === href || current.startsWith(href + "/");

/** The one bar: frosted, sticks to the top. `current` is the path of the page being shown. */
export function SiteNav({ current, cta }: { current: string; cta: React.ReactNode }) {
  return (
    <header className="lnav">
      <div className="lnav__in">
        <a className="lnav__title" href="/" aria-label="Norey, home">
          {/* Norey's logo (public/brand): the black-mic one on the light bar, the ivory-mic one on the dark bar (site.css) */}
          <span className="lnav__mark" data-mark="">
            <LogoImg className="logo--on-dark" src="/brand/mark-on-dark.png" />
            <LogoImg className="logo--on-light" src="/brand/mark.png" />
          </span>
          <span aria-hidden="true">Norey</span>
        </a>
        <nav className="lnav__links" aria-label="Main">
          {PAGES.map(([href, label]) => (
            <a key={href} href={href} aria-current={isCurrent(href, current) ? "page" : undefined}>
              {label}
              {isCurrent(href, current) && <span className="lnav__cur" aria-hidden="true" />}
            </a>
          ))}
        </nav>
        {cta}
        <button className="lnav__menu" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="menu">
          <span />
          <span />
        </button>
      </div>
    </header>
  );
}

/** The phone menu the bar's button opens. */
export function SiteMenu({ current, cta }: { current: string; cta: React.ReactNode }) {
  return (
    <div className="menu" id="menu">
      {PAGES.map(([href, label], i) => (
        <a key={href} href={href} aria-current={isCurrent(href, current) ? "page" : undefined} style={{ "--i": i } as React.CSSProperties}>
          {label}
        </a>
      ))}
      <span style={{ display: "contents", "--i": PAGES.length } as React.CSSProperties}>{cta}</span>
    </div>
  );
}

function FootCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="foot__col">
      <h3>
        {/* Phones with JavaScript fold the column behind this button; elsewhere a plain heading shows. */}
        <button className="foot__fold" type="button" aria-expanded="false">
          {title}
          <span className="plus" aria-hidden="true" />
        </button>
        <span className="foot__h">{title}</span>
      </h3>
      <div className="foot__list">
        <ul>{children}</ul>
      </div>
    </div>
  );
}

/** `home` is "" on pages that carry the booking sheet, "/" on the others. */
export function Footer({ home, crumbs, content, packages }: { home: "" | "/"; crumbs: string[]; content: AllContent; packages: SitePackage[] }) {
  const { contact, footer } = content;
  const wa = `https://wa.me/${contact.whatsapp}`;
  const tel = `tel:${contact.phone}`;
  const phone = formatPhone(contact.phone);
  const social = ([
    ["Instagram", contact.instagram],
    ["Telegram", contact.telegram],
    ["TikTok", contact.tiktok],
  ] as const).filter(([, url]) => url);
  return (
    <footer data-light="" className="foot">
      <div className="thread" aria-hidden="true" />
      <div className="wrap">
        <div className="foot__top">
          <div className="foot__brand">
            <a className="foot__home" href="/">
              {/* Norey's full logo, as Yeron made it (public/brand) */}
              {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed file in public/, already its final size */}
              <img className="foot__logo" src="/brand/logo-by-yeron.png" alt="Norey Wedding Podcast by Yeron" width={332} height={400} decoding="async" />
            </a>
            <div className="foot__ctas">
              <a className="pill pill--gold pill--sm" href={wa} target="_blank" rel="noopener">WhatsApp us</a>
              <a className="pill pill--ghost pill--sm" href={tel}>Call us</a>
            </div>
          </div>
        <div className="foot__dir">
          <FootCol title="Explore">
            <li><a href="/who-sits-down">Who sits down</a></li>
            <li><a href="/how-it-works">How it works</a></li>
            <li><a href="/how-it-works#keep">What we deliver</a></li>
            <li><a href="/questions">Questions</a></li>
          </FootCol>
          <FootCol title="Packages">
            {packages.map((p) => (
              <li key={p.slug}><a href={`/packages/${p.slug}`}>{p.name}</a></li>
            ))}
            <li><a href="/packages#compare">Compare packages</a></li>
          </FootCol>
          <FootCol title="For planners">
            <li><a href="/planners">Work with Norey</a></li>
            <li>
              {home === "" ? (
                // Pages with the booking sheet open it here instead of reloading (review r11 #10).
                <BookLink className="foot__link" whatsapp={contact.whatsapp} planner>Ask about a wedding</BookLink>
              ) : (
                <Link href="/?book=planner">Ask about a wedding</Link>
              )}
            </li>
          </FootCol>
          <FootCol title="Contact">
            <li><a href={tel}>{phone}</a></li>
            <li><a href={`mailto:${contact.email}`}>{contact.email}</a></li>
            <li>{contact.place}</li>
          </FootCol>
          {social.length > 0 && (
            <FootCol title="Follow">
              {social.map(([label, url]) => (
                <li key={label}><a href={url} target="_blank" rel="noopener">{label}</a></li>
              ))}
            </FootCol>
          )}
        </div>
        </div>
        {footer.note && <p className="foot__note">{footer.note}</p>}
        <div className="foot__legal">
          {crumbs.length > 0 && (
            <nav className="foot__crumb" aria-label="Breadcrumb">
              <a href="/">Norey</a>
              {crumbs.map((c, i) => (
                <span key={c} style={{ display: "contents" }}>
                  <span className="foot__sep" aria-hidden="true" />
                  <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c}</span>
                </span>
              ))}
            </nav>
          )}
          <p>Copyright © {new Date().getFullYear()} Norey Wedding Podcast by Yeron. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
