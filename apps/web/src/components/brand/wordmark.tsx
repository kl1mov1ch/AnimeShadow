import { useSiteSeason } from "@/lib/site-season";
import "./season-logo.css";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Samurai } from "./samurai";
import { LogoGlyph } from "./logo-glyph";
import { SlicedGlyph } from "./sliced-glyph";

/**
 * The site's name as a link home. Nothing moves while it is left alone; the
 * mark and the name light up each on its own: pointing at the 影 makes it
 * glow, pointing at the name runs a band of light through the letters (the
 * button sweep, clipped to the text). Keyboard focus lights both.
 *
 * "slice" swaps the mark for SlicedGlyph, which comes apart along diagonal
 * cuts and joins back up.
 */
export function Wordmark({
  size = "md",
  effect = "shine",
  mascot = false,
  className,
  textClassName,
}: {
  mascot?: boolean;
  size?: "md" | "lg";
  effect?: "shine" | "slice";
  className?: string;
  /** Sizes the name alone — the mark keeps its size. */
  textClassName?: string;
}) {
  const season = useSiteSeason().data?.season ?? "default";
  const winter = season === "winter";
  const subtitle = winter ? "С Новым годом!" : "Ночь Хэллоуина";
  return (
    <Link
      to="/"
      data-season={season} aria-label={season === "default" ? "AnimeShadow" : "AnimeShadow · " + subtitle}
      className={cn(
        "wordmark group inline-flex shrink-0 items-center font-display text-lg tracking-tight outline-none",
        size === "lg" ? "gap-2" : "gap-1.5",
        className,
      )}
    >
      {season !== "default" ? (
        <span className="holiday-mark" aria-hidden>
          <LogoGlyph className="size-full" />
          <svg viewBox="0 0 42 23" fill="none">
            {winter ? <>
              <path d="M5 17Q10 -3 26 3Q36 5 38 14L26 10L28 17Z" fill="#ea244a"/>
              <path d="M27 5L25 11L28 16L32 10L37 13Z" fill="#9d143e"/>
              <path d="M5 17Q15 12 28 16" stroke="#f6fcff" strokeWidth="6" strokeLinecap="round"/>
              <circle cx="37" cy="14" r="4.3" fill="white"/>
            </> : <>
              <path d="M6 17L15 1L30 5L21 6L29 16Z" fill="#8852ca" stroke="#d596fd"/>
              <path d="M10 12L26 10L28 14L9 16Z" fill="#ff892b"/>
              <path d="M0 19Q20 9 40 17Q23 22 0 19" fill="#c19afa"/>
              <rect x="17" y="10" width="5" height="4" stroke="#ffdf81"/>
            </>}
          </svg>
        </span>
      ) : effect === "shine" ? (
        <LogoGlyph className={cn("wordmark-glyph text-primary", size === "lg" && "text-2xl")} />
      ) : (
        <SlicedGlyph className={cn("text-[1.15em] text-primary", size === "lg" && "text-[1.7em]")} />
      )}
      <span aria-hidden className="brand-lockup"><span className={cn("wordmark-text", textClassName)}>
        AnimeShadow
      </span>{season !== "default" && <small>{subtitle}</small>}</span>
      {mascot && <span className="header-companion"><Samurai branded /></span>}
    </Link>
  );
}
