import type { AnimeSummary } from "@animeshadow/shared";
import { useState, type ImgHTMLAttributes } from "react";
import { PosterFallback } from "@/components/anime/poster-fallback";
import { imageSrc } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A poster that never shows a broken picture.
 *
 * Three states, not one. Until the file arrives the slot is a quiet
 * placeholder the same shape and colour as the card, so a grid mid-load
 * reads as a grid rather than as holes. If the file never arrives — a dead
 * CDN link, a title whose art was pulled upstream, a blocked host — it
 * falls through to the drawn fallback instead of the browser's own broken
 * icon and alt text, which is what the card used to show.
 *
 * A missing `imageUrl` was already handled; a URL that is present but does
 * not load was not, and that is the common case: the catalogue stores
 * whatever the provider said at import time, and those links rot.
 */
export function AnimePoster({
  anime,
  title,
  /** Prefer the small variant everywhere — slow links, dense grids. */
  small = false,
  priority = false,
  className,
}: {
  anime: Pick<AnimeSummary, "id" | "imageUrl" | "imageLargeUrl">;
  title: string;
  small?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);

  const candidates = [anime.imageLargeUrl, anime.imageUrl].filter((url): url is string => !!url);
  const current = candidates.find((url) => !failed.includes(url));


  if (!current || current.startsWith("/covers/editorial/")) {
    return <PosterFallback title={title} seed={anime.id} />;
  }

  return (
    <CoverImage
      key={current}
      src={imageSrc(current, small ? 240 : 480)}
      alt=""
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={() => setFailed((urls) => [...urls, current])}
      className={className}
    />
  );
}

/** Keep landscape artwork intact. The backdrop reuses the already loaded file. */
export function CoverImage({ className, alt, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [shape, setShape] = useState<"loading" | "portrait" | "wide">("loading");
  return (
    <>
      {shape === "loading" && <span aria-hidden className="absolute inset-0 bg-gradient-to-br from-muted via-muted/60 to-muted motion-safe:animate-pulse" />}
      {shape === "wide" && (
        <img aria-hidden alt="" src={props.src} className="absolute inset-0 size-full scale-125 object-cover opacity-60 blur-lg" />
      )}
      <img {...props} alt={alt ?? ""}
        onLoad={({ currentTarget: img }) => setShape(img.naturalWidth >= img.naturalHeight ? "wide" : "portrait")}
        className={cn(
          "relative size-full object-cover transition-[transform,opacity] duration-500 motion-reduce:transition-none",
          className,
          shape === "loading" ? "opacity-0" : "opacity-100",
          shape === "wide" && "object-contain",
        )} />
    </>
  );
}
