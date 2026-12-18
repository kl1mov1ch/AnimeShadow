import { useSiteSeason } from "@/lib/site-season";
import { SeasonScene } from "./season-art";
import { type CSSProperties, useEffect, useRef } from "react";

// Four star profiles and five trails, appearing in sequence.
const METEORS = Array.from({ length: 20 }, (_, i) => ({
  left: `${15 + (i * 47) % 98}%`,
  top: `${(i * 31) % 62}%`,
  color: ["#ff5679", "#ff947d", "#fff3ec", "#dcabff", "#ff315d"][i % 5],
  "--angle": `${-24 - (i * 7) % 28}deg`,
  "--tail": `${64 + (i * 29) % 115}px`,
  "--delay": `${i * 2.8}s`,
} as CSSProperties));

export default function SiteBackground() {
  const season = useSiteSeason().data?.season ?? "default";
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    const device = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    el.dataset.economy = String(
      (device.hardwareConcurrency || 4) <= 4 || (device.deviceMemory ?? 8) <= 4,
    );
    el.dataset.saveData = String(device.connection?.saveData ?? false);
    const sync = () => {
      const playing = [...document.querySelectorAll("video")].some(
        (video) => !video.hasAttribute("data-hero-preview") && !video.paused && !video.ended,
      );
      el.dataset.paused = String(document.hidden || playing);
    };
    document.documentElement.dataset.siteBackground = "cosmic";
    sync();
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("play", sync, true);
    document.addEventListener("pause", sync, true);
    document.addEventListener("ended", sync, true);
    return () => {
      delete document.documentElement.dataset.siteBackground;
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("play", sync, true);
      document.removeEventListener("pause", sync, true);
      document.removeEventListener("ended", sync, true);
    };
  }, []);
  return (
    <div ref={scene} className="site-scenery" aria-hidden>
      <picture className="scenery-galaxy">
        <source media="(max-width: 767px)" srcSet="/celestial/sky-mobile.webp" type="image/webp" />
        <source srcSet="/celestial/milky-way.webp" type="image/webp" />
        <img src="/celestial/milky-way.png" alt="" decoding="async" />
      </picture>
      <picture className="scenery-moon">
        <source srcSet="/celestial/dragon-moon.webp" type="image/webp" />
        <img src="/celestial/dragon-moon.png" alt="" decoding="async" />
      </picture>
      {season === "default" && <div className="scenery-showers">
        {METEORS.map((style, i) => <i key={i} style={style} />)}
      </div>}
      <div className="scenery-content-shade" />
      <SeasonScene season={season} />
    </div>
  );
}
