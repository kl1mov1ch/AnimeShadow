import { useEffect, useRef, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { LogoGlyph } from "@/components/brand/logo-glyph";

import "./editorial-poster.css";

interface PosterFallbackProps {
  title: string;
  /** Stable seed (anime / character id) so the same entry always looks the same. */
  seed: number;
  variant?: "poster" | "avatar";
  className?: string;
}

/** Preserve character initials and give missing title artwork a custom site cover. */
export function PosterFallback({
  title,
  seed,
  variant = "poster",
  className,
}: PosterFallbackProps) {
  const hue = (seed * 47) % 360;
  const hue2 = (hue + 40) % 360;
  const style = {
    "--pf-a": `oklch(0.32 0.09 ${hue})`,
    "--pf-b": `oklch(0.19 0.05 ${hue2})`,
  } as CSSProperties;

  if (variant === "avatar") {
    return (
      <div
        style={style}
        className={cn(
          "flex size-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,var(--pf-a),var(--pf-b))] font-display text-lg text-white/85",
          className,
        )}
      >
        {(title || "?").charAt(0).toUpperCase()}
      </div>
    );
  }

  const ids = [2680, 32629, 38878, 39375, 39759, 61122];
  const art = ids.includes(seed) ? seed : ids[Math.abs(seed) % ids.length];
  return (
    <div role="img" aria-label={title + " · Обложка AnimeShadow"} className={cn("as-poster", className)}>
      <img className="as-poster-scene" src={`/covers/editorial/${art}.webp`} alt="" />
      <span className="as-poster-copy">
        <span><LogoGlyph /> AnimeShadow</span>
        <strong className="font-display" style={{ fontSize: title.length > 78 ? "5.2cqw" : title.length > 45 ? "6.2cqw" : title.length > 25 ? "7.4cqw" : "9cqw" }}>{title}</strong>
      </span>
      <Samurai />
    </div>
  );
}

function Samurai() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      node.style.removeProperty("--eye-x");
      node.style.removeProperty("--eye-y");
    };
    function look(e: PointerEvent) {
      if (frame || reduced.matches || e.pointerType !== "mouse") return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = node!.getBoundingClientRect();
        if (!box.width || box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) return;
        const dx = e.clientX - (box.left + box.width * .49);
        const dy = e.clientY - (box.top + box.height * .68);
        const scale = 23 / Math.max(box.width * .6, Math.hypot(dx, dy));
        node!.style.setProperty("--eye-x", dx * scale + "%");
        node!.style.setProperty("--eye-y", dy * scale + "%");
      });
    }
    window.addEventListener("pointermove", look, { passive:true });
    document.documentElement.addEventListener("pointerleave", reset);
    reduced.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pointermove", look);
      document.documentElement.removeEventListener("pointerleave", reset);
      reduced.removeEventListener("change", reset);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <span ref={ref} className="as-samurai" aria-hidden>
      <img src="/covers/samurai.webp" alt="" />
      <span className="samurai-eye" /><span className="samurai-eye" />
    </span>
  );
}
