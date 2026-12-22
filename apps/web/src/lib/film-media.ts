import type { SkipSegmentRaw, WatchSource } from "@animeshadow/shared";
import { apiRequest } from "./api";
import type { FilmMedia } from "./film-timeline";

function videoDuration(url: string, signal: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    const cleanup = () => {
      signal.removeEventListener("abort", fail);
      video.onloadedmetadata = video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };
    const fail = () => {
      cleanup();
      reject(new Error("Недоступны метаданные"));
    };
    if (signal.aborted) return fail();
    signal.addEventListener("abort", fail);
    video.preload = "metadata";
    video.crossOrigin = "anonymous";
    video.onerror = fail;
    video.onloadedmetadata = () => {
      const length = video.duration;
      cleanup();
      resolve(length);
    };
    video.src = url;
  });
}

export function playlistDuration(body: string) {
  if (!body.trimStart().startsWith("#EXTM3U") || !/^#EXT-X-ENDLIST\s*$/m.test(body)) return 0;
  let length = 0;
  for (const line of body.split(/\r?\n/)) {
    if (!line.startsWith("#EXTINF:")) continue;
    const value = Number(line.slice(8).split(",")[0]);
    if (!Number.isFinite(value) || value <= 0) return 0;
    length += value;
  }
  return length;
}

async function hlsDuration(url: string, signal: AbortSignal, master = true): Promise<number> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Плейлист недоступен");
  const text = await response.text();
  const variant = /^#EXT-X-STREAM-INF:[^\n]*\n([^#\r\n]+)/m.exec(text)?.[1];
  if (master && variant) {
    const next = new URL(variant.trim(), response.url);
    if (next.protocol === "https:" || next.origin === location.origin) return hlsDuration(next.href, signal, false);
  }
  return playlistDuration(text);
}

export async function filmMarks(animeId: number, episode: number, signal: AbortSignal) {
  try {
    const data = await apiRequest<{segments?: SkipSegmentRaw[]}>(`/anime/${animeId}/skip-times`, {
      signal, query: { episode },
    });
    return data.segments ?? [];
  } catch { return []; }
}

export async function filmMedia(animeId: number, source: WatchSource, episode: number, url: string, signal: AbortSignal): Promise<FilmMedia> {
  const meta = source.episodeMeta?.[episode];
  const abort = new AbortController();
  const cancel = () => abort.abort();
  const timeout = setTimeout(cancel, 16000);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const marks = filmMarks(animeId, episode, abort.signal);
    const duration = meta?.durationSeconds || await (source.format === "mp4"
      ? videoDuration(url, abort.signal) : hlsDuration(url, abort.signal));
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Нет точной длительности");
    return { episode, duration, opening: meta?.opening ?? null, segments: await marks };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
    cancel();
  }
}
