import type { SkipSegmentRaw } from "@animeshadow/shared";
import { fitSegments } from "./skip-times";

export type FilmOptions = { first: number; last: number; op: boolean; ed: boolean; source: string };
export type FilmSave = FilmOptions & { episode: number; seconds: number; finished: boolean };
export type FilmMedia = {
  episode: number;
  duration: number;
  opening?: { start: number; stop: number } | null;
  segments: SkipSegmentRaw[];
  unseekable?: boolean;
};

export function validRange(first: number, last: number, available: number[]) {
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first || last - first >= available.length) return false;
  const ids = new Set(available);
  for (let n = first; n <= last; n++) if (!ids.has(n)) return false;
  return true;
}

export function readFilm(key: string): FilmSave | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!data || ![data.first, data.last, data.episode].every(Number.isSafeInteger) ||
        data.first < 1 || data.first > data.episode || data.episode > data.last ||
        !Number.isFinite(data.seconds) || data.seconds < 0 || typeof data.source !== "string" ||
        ![data.op, data.ed, data.finished].every(v => typeof v === "boolean")) return null;
    return data;
  } catch { return null; }
}

export function buildFilm(media: FilmMedia[], options: Pick<FilmOptions, "op" | "ed">) {
  let total = 0;
  const chapters = media.map(({ episode, duration, segments, opening, unseekable }) => {
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("Нет длительности серии " + episode);
    const start = total;
    const cuts = unseekable ? [] : fitSegments(segments, duration, opening)
      .filter(s => s.exact && s.kind !== "recap" && options[s.kind]);
    const spans: { from: number; to: number; offset: number }[] = [];
    let cursor = 0;
    function append(to: number) {
      if (to <= cursor) return;
      spans.push({ from: cursor, to, offset: total });
      total += to - cursor;
    }
    for (const cut of cuts) {
      append(cut.start);
      cursor = Math.max(cursor, cut.stop);
    }
    append(duration);
    // Inconsistent marks covering the entire episode cannot be trusted.
    if (!spans.length) {
      cuts.length = 0;
      cursor = 0;
      append(duration);
    }
    const missing = (["op", "ed"] as const).filter(k => options[k] && !cuts.some(s => s.kind === k));
    return { episode, start, end: total, duration, spans, missing };
  });
  return { chapters, total };
}
export type FilmTimeline = ReturnType<typeof buildFilm>;
export type Chapter = FilmTimeline["chapters"][number];

export function filmTime(chapter: Chapter, seconds: number) {
  for (const span of chapter.spans) {
    if (seconds < span.to) return span.offset + Math.max(0, seconds - span.from);
  }
  return chapter.end;
}

export function locateFilm(timeline: FilmTimeline, time: number) {
  const t = Math.max(0, Math.min(time, timeline.total));
  const chapter = timeline.chapters.find(c => t < c.end) ?? timeline.chapters[timeline.chapters.length - 1]!;
  const span = chapter.spans.find(s => t < s.offset + (s.to - s.from)) ?? chapter.spans[chapter.spans.length - 1]!;
  return { episode: chapter.episode, seconds: Math.min(span.to, span.from + (t - span.offset)) };
}
