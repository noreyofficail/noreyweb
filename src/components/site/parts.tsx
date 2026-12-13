/* Small server-rendered pieces shared by every public page. */
import type { Icon } from "@/lib/packages";
import type { Photo as PhotoData } from "@/lib/site-data";

/** The draft logo: a microphone behind two interlocking rings. */
export function Mark() {
  return (
    <svg className="mk" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <g className="mk__mic">
        <rect className="mk__head" x="50" y="12" width="20" height="42" rx="10" />
        <path className="mk__grille" d="M53.5 22h13M53.5 28h13M53.5 34h13M53.5 40h13" />
        <path className="mk__stand" d="M60 93v13M50 107h20" />
      </g>
      <circle className="mk__ring mk__ring--a" cx="44" cy="70" r="26" pathLength={1} transform="rotate(-90 44 70)" />
      <circle className="mk__ring mk__ring--b" cx="76" cy="70" r="26" pathLength={1} transform="rotate(-90 76 70)" />
      <path className="mk__gap" d="M64.49 86.01A26 26 0 0 1 54.57 93.75" />
      <path className="mk__lock" d="M64.49 86.01A26 26 0 0 1 54.57 93.75" />
    </svg>
  );
}

/** Gold gradient and line icons, defined once per page and referenced with <use>. */
export function SvgDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="16" y1="40" x2="104" y2="100">
          <stop offset="0" stopColor="#F6E7BE" />
          <stop offset=".38" stopColor="#D6B06A" />
          <stop offset=".68" stopColor="#A47A30" />
          <stop offset="1" stopColor="#EBD08F" />
        </linearGradient>
      </defs>
      <symbol id="i-cam" viewBox="0 0 28 24"><rect x="2" y="6" width="17" height="13" rx="3.5" /><path d="M19 10.5 26 7v11l-7-3.5" /></symbol>
      <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></symbol>
      <symbol id="i-play" viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="3.5" /><path d="M10 9v6l5-3z" /></symbol>
      <symbol id="i-mic" viewBox="0 0 24 24"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7" /></symbol>
      <symbol id="i-gimbal" viewBox="0 0 24 24"><path d="M4 15c3-6 13-6 16 0" /><path d="M17.5 12.2 20 15l-3.2 1.1" /><rect x="9" y="15" width="6" height="5" rx="1.5" /></symbol>
      <symbol id="i-gallery" viewBox="0 0 24 24"><rect x="3" y="7" width="15" height="13" rx="3" /><path d="M7 4h11a3 3 0 0 1 3 3v9" /><path d="m5.5 17 3.5-4 3 3 2-2 2 3" /></symbol>
      <symbol id="i-drive" viewBox="0 0 24 24"><rect x="6.5" y="9" width="11" height="13" rx="2.5" /><path d="M9 9V3h6v6M10.5 5.5h.01M13.5 5.5h.01" /></symbol>
    </svg>
  );
}

export function Ic({ name }: { name: Icon }) {
  return (
    <svg className="ic" aria-hidden="true">
      <use href={`#i-${name}`} />
    </svg>
  );
}

type PhotoProps = {
  photo: PhotoData | null | undefined;
  sizes: string;
  /** Empty for decorative photos; omitted to use the photo's own description. */
  alt?: string;
  className?: string;
  eager?: boolean;
  style?: React.CSSProperties;
};

/** Photos are resized when uploaded, so the browser just picks the right width. */
export function Photo({ photo, sizes, alt, className, eager, style }: PhotoProps) {
  if (!photo) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- photos are already resized to WebP widths on upload
    <img
      className={className}
      src={photo.src}
      srcSet={photo.srcSet}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={alt ?? photo.alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      style={style}
    />
  );
}

/** A wall of photos turned and tilted back, the same angles as the "Who sits down" wall, used as a
 *  quiet backdrop elsewhere. Decorative. With drift, a second copy lets it slide upward without end
 *  (CSS only; still for reduced motion). */
export function PhotoWall({ photos, cols, cells, sizes, drift = false }: { photos: PhotoData[]; cols: number; cells: number; sizes: string; drift?: boolean }) {
  if (!photos.length) return null;
  // each row starts two photos further on, so the same photo never sits right above itself
  const items = Array.from({ length: cells }, (_, i) => photos[(i + Math.floor(i / cols) * 2) % photos.length]);
  const set = (k: number) => (
    <div className="pwall__set" key={k}>
      {items.map((p, i) => <Photo key={i} photo={p} sizes={sizes} alt="" />)}
    </div>
  );
  return (
    <div className={`pwall${drift ? " pwall--drift" : ""}`} aria-hidden="true" style={{ "--cols": cols } as React.CSSProperties}>
      <div className="pwall__plane">
        <div className="pwall__track">{drift ? [set(0), set(1)] : set(0)}</div>
      </div>
    </div>
  );
}

/* ---------- camera layout drawing ---------- */
// [camera x, camera y, aim x, aim y, half-width of view]
type Cam = [number, number, number, number, number];
const SIDE_A: Cam = [28, 124, 160, 70, 18];
const SIDE_B: Cam = [212, 124, 80, 70, 18];
const CENTRE_1: Cam = [120, 138, 120, 70, 48];
const CENTRE_3: Cam = [120, 140, 120, 70, 48];
const layoutCams = (cameras: number): Cam[] => (cameras <= 1 ? [CENTRE_1] : cameras === 2 ? [SIDE_A, SIDE_B] : [SIDE_A, SIDE_B, CENTRE_3]);

/** Where the cameras sit. Rendered on the server so it shows without JavaScript (review r11 #7). */
export function Rig({ cameras, gimbal, id }: { cameras: number; gimbal: boolean; id: string }) {
  const railId = `rail-${id}`;
  return (
    <svg viewBox="0 0 240 156" focusable="false" aria-hidden="true">
      <rect className="floor" x="2" y="2" width="236" height="152" rx="18" pathLength={1} />
      {layoutCams(cameras).map(([x, y, tx, ty, w], i) => {
        const ang = (Math.atan2(ty - y, tx - x) * 180) / Math.PI;
        const d = Math.round(Math.hypot(tx - x, ty - y) + 14);
        return (
          <g className="cam-g" key={i}>
            <g transform={`translate(${x} ${y}) rotate(${ang.toFixed(1)})`}>
              <path className="cone" d={`M10 0L${d} ${-w}L${d} ${w}Z`} />
              <g className="cam">
                <rect x="-9" y="-6" width="14" height="12" rx="2.5" />
                <path d="M5 -3.5L10 -6L10 6L5 3.5Z" />
              </g>
            </g>
          </g>
        );
      })}
      <rect className="seat" x="64" y="56" width="26" height="28" rx="8" />
      <circle className="head" cx="82" cy="70" r="6.5" />
      <rect className="seat" x="150" y="56" width="26" height="28" rx="8" />
      <circle className="head" cx="158" cy="70" r="6.5" />
      <circle className="table" cx="120" cy="70" r="13" />
      <circle className="micdot" cx="120" cy="70" r="3.5" />
      {gimbal && (
        <>
          <path className="gimbal-rail" id={railId} d="M52 30Q120 -4 188 30" />
          <circle className="gimbal gimbal--still" r="4.5" cx="120" cy="13" />
          <circle className="gimbal gimbal--move" r="4.5">
            <animateMotion dur="6s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;.5;1" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1">
              <mpath href={`#${railId}`} />
            </animateMotion>
          </circle>
        </>
      )}
    </svg>
  );
}

/** Splits spoken words into spans that light up one by one; screen readers get the whole sentence. */
export function Words({ text, className, quote }: { text: string; className: string; quote?: boolean }) {
  const words = text.trim().split(/\s+/);
  return (
    <>
      <span className="sr-only">{quote ? `“${text.trim()}”` : text.trim()}</span>
      {words.map((w, i) => (
        <span key={i} aria-hidden="true">
          <span className={className}>{(quote && i === 0 ? "“" : "") + w + (quote && i === words.length - 1 ? "”" : "")}</span>{" "}
        </span>
      ))}
    </>
  );
}

/** A heading as plain words, its last word set apart (.ac in site.css). */
export function Head({ text }: { text: string }) {
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return <>{text.trim()}</>;
  return (
    <>
      {words.slice(0, -1).join(" ")} <em className="ac">{words[words.length - 1]}</em>
    </>
  );
}

