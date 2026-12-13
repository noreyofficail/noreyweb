/* A "Check your date" / "Book" control. Once the page's script has run, BookingSheet catches the
   click on [data-book] and opens the booking sheet instead. Until then (a slow phone still loading,
   or a phone too old for the site's script, such as iOS 15) it is a plain link to WhatsApp with
   the request written out, so the tap is never lost. */
export function BookLink({
  whatsapp, pack = "", packName, planner = false, className, label, children,
}: {
  whatsapp: string; pack?: string; packName?: string; planner?: boolean; className: string; label?: string; children: React.ReactNode;
}) {
  const text = planner
    ? "Hello Norey, I plan weddings and would like to ask about one."
    : `Hello Norey, I would like to check a date${packName ? ` for the ${packName} package` : ""}.`;
  return (
    <a
      className={className}
      href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`}
      data-book={pack}
      data-role={planner ? "Planner" : undefined}
      aria-label={label}
    >
      {children}
    </a>
  );
}
