import type { HeroClips } from "@animeshadow/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { allowHeroPreview, type DirectPreview } from "@/lib/hero-preview";

export function HeroVideoPreview({ animeId, visible, onPlayingChange }: { animeId: number; visible: boolean; onPlayingChange: (value: boolean) => void }) {
  const [settled, setSettled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const failed = useCallback(() => setAttempt((n) => Math.min(n + 1, 2)), []);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!visible || !allowHeroPreview(connection)) { setSettled(false); return; }
    let timer: ReturnType<typeof setTimeout>;
    const defer = () => {
      clearTimeout(timer);
      setSettled(false);
      timer = setTimeout(() => setSettled(true), 550);
    };
    defer();
    window.addEventListener("scroll", defer, { passive: true });
    return () => { clearTimeout(timer); window.removeEventListener("scroll", defer); };
  }, [visible]);
  const { data, isFetched } = useQuery({
    queryKey: ["hero-clips"], staleTime: 60_000, enabled: settled && visible, retry: 1,
    queryFn: ({ signal }) => apiRequest<HeroClips>("/hero-clips", { signal }),
  });
  const clips = data?.[animeId];
  const local = clips ? [...new Set(window.innerWidth <= 768 ? [clips.sd, clips.hd] : [clips.hd, clips.sd])][attempt] : null;
  const { data: external } = useQuery({
    queryKey: ["direct-preview", animeId], staleTime: 10 * 60_000,
    enabled: settled && visible && isFetched && !local,
    queryFn: ({ signal }) => apiRequest<{ preview: DirectPreview | null }>(`/anime/${animeId}/preview`, { signal }), retry: false,
  });
  const url = local ?? external?.preview?.url;
  if (!settled || !visible || !url) return null;
  return <PreviewClip key={url} url={url} onPlayingChange={onPlayingChange} onFailure={local ? failed : undefined} />;
}

/** One active video; stalled playback reveals the already loaded image underneath. */
function PreviewClip({ url, onPlayingChange, onFailure }: { url: string; onPlayingChange: (value: boolean) => void; onFailure?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let alive = true;
    let done = false;
    let stall: ReturnType<typeof setTimeout>;
    const fail = () => { if (alive && !done) { done = true; clearTimeout(stall); setFailed(true); setPlaying(false); onFailure?.(); video.pause(); video.removeAttribute("src"); video.load(); } };
    const arm = () => { if (done) return; setPlaying(false); clearTimeout(stall); stall = setTimeout(fail, 5000); };
    const started = () => { clearTimeout(stall); if (alive) setPlaying(true); };
    let offset = 0;
    const seekOpening = () => {
      // Local MP4 previews have already been trimmed by the server.
      if (!onFailure && video.duration >= 32) { offset = 20; video.currentTime = offset; }
    };
    const ready = () => { if (!done && !video.seeking) void video.play().catch(fail); };
    const time = () => { if (!done && (video.ended || video.currentTime >= offset + 12)) { done = true; clearTimeout(stall); setPlaying(false); video.pause(); video.removeAttribute("src"); video.load(); } };
    video.addEventListener("loadedmetadata", seekOpening);
    video.addEventListener("canplay", ready);
    video.addEventListener("playing", started);
    video.addEventListener("waiting", arm);
    video.addEventListener("error", fail);
    video.addEventListener("timeupdate", time);
    video.addEventListener("ended", time);
    // Restore on every setup, including React Strict Mode's setup/cleanup/setup.
    video.muted = true;
    video.src = url.startsWith("/") ? `${(import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")}${url}` : url;
    video.load(); arm();
    return () => {
      alive = false; clearTimeout(stall);
      video.removeEventListener("loadedmetadata", seekOpening);
      video.removeEventListener("canplay", ready);
      video.removeEventListener("playing", started);
      video.removeEventListener("waiting", arm);
      video.removeEventListener("error", fail);
      video.removeEventListener("timeupdate", time);
      video.removeEventListener("ended", time);
      video.pause(); video.removeAttribute("src"); video.load();
    };
  }, [url, onFailure]);
  useEffect(() => {
    onPlayingChange(playing && !failed);
    return () => onPlayingChange(false);
  }, [playing, failed, onPlayingChange]);
  return <video ref={ref} data-hero-preview aria-hidden tabIndex={-1} muted playsInline controls={false} disableRemotePlayback draggable={false} preload="auto" disablePictureInPicture
    className={`pointer-events-none absolute inset-0 z-[11] size-full object-cover transition-opacity duration-500 ${playing && !failed ? "opacity-100" : "opacity-0"}`} />;
}
