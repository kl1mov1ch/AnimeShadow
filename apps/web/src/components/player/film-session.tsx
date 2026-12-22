import type { WatchSource } from "@animeshadow/shared";
import { useEffect, useRef, useState, useMemo, type ComponentProps } from "react";
import { ChevronLeftIcon, ChevronRightIcon, ChevronDownIcon, MicIcon, ClapperboardIcon, PlayIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dubName } from "@/lib/playback-sources";
import { buildFilm, filmTime, locateFilm, readFilm, validRange, type FilmMedia, type FilmSave, type FilmTimeline } from "@/lib/film-timeline";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { filmMedia, filmMarks } from "@/lib/film-media";
import { formatTime } from "./seek-bar";
import type { CustomHlsPlayer, PlayerSkin } from "../anime/watch-section";

export type FilmControl = {
  timeline: FilmTimeline;
  episode: number;
  seek: (time: number) => void;
};

export function FilmBar({ film, seconds, wake }: { film: FilmControl; seconds: number; wake: () => void }) {
  const { timeline, episode } = film;
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);
  const current = filmTime(timeline.chapters.find(c => c.episode === episode)!, seconds);
  const time = hover ?? current;
  const target = locateFilm(timeline, time);
  const percent = time / timeline.total * 100;
  const label = `Серия ${target.episode} · ${formatTime(target.seconds)}`;
  function point(event: React.PointerEvent<HTMLInputElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return timeline.total * Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  }
  return (
    <div className="relative mx-1 text-[11px] font-semibold tabular-nums text-white" onPointerDown={e => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-1 drop-shadow-md">
        <span>{formatTime(time)}</span>
        <span className="rounded bg-black/70 px-2 py-0.5">{label}</span>
        <span>−{formatTime(timeline.total - time)}</span>
      </div>
      <div className="relative h-8 rounded focus-within:ring-2 focus-within:ring-primary">
        <div className="absolute inset-x-0 top-2 h-1.5 overflow-hidden rounded-full bg-white/35">
          <div className="h-full bg-primary" style={{ width: current / timeline.total * 100 + "%" }} />
        </div>
        {timeline.chapters.map((c, i) => (
          <span key={c.episode} className="absolute top-1 h-3 border-l border-white/90 text-center leading-none"
            style={{ left: c.start / timeline.total * 100 + "%", width: (c.end - c.start) / timeline.total * 100 + "%" }}>
            {(i % Math.ceil(timeline.chapters.length / 9) === 0 || c.episode === episode) &&
              <span className="relative top-3.5 rounded bg-black/65 px-1">{c.episode}</span>}
          </span>
        ))}
        <span className="absolute top-1 size-3.5 -translate-x-1/2 rounded-full bg-white shadow" style={{ left: percent + "%" }} />
        <input aria-label="Перемотка фильма" aria-valuetext={label} type="range" min={0} max={timeline.total} step="any"
          className="absolute inset-0 h-full w-full cursor-pointer touch-none opacity-0" value={current}
          onFocus={wake} onChange={event => { if (!dragging.current) film.seek(event.currentTarget.valueAsNumber); }} onPointerDown={event => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            dragging.current = true;
            setHover(point(event));
            wake();
          }}
          onPointerMove={event => { if (dragging.current || event.pointerType === "mouse") setHover(point(event)); wake(); }}
          onPointerLeave={() => { if (!dragging.current) setHover(null); }}
          onLostPointerCapture={() => { dragging.current = false; setHover(null); }}
          onPointerUp={event => { if (dragging.current) film.seek(point(event)); dragging.current = false; setHover(null); }}
          onKeyDown={event => {
            const offsets: Record<string, number> = { ArrowRight: 5, ArrowLeft: -5, ArrowDown: -5, ArrowUp: 5, PageUp: 60, PageDown: -60, Home: -current, End: timeline.total };
            if (!(event.key in offsets)) return;
            event.preventDefault();
            setHover(null);
            wake();
            film.seek(current + offsets[event.key]!);
          }} />
      </div>
    </div>
  );
}

function episodeWord(n: number) {
  if (n % 100 >= 11 && n % 100 <= 14) return "серий";
  if (n % 10 === 1) return "серию";
  return n % 10 >= 2 && n % 10 <= 4 ? "серии" : "серий";
}

type Props = {
  onStart: () => void;
  animeId: number;
  storageKey: string;
  initial: FilmSave;
  sources: WatchSource[];
  limit: number;
  skin: PlayerSkin;
  title: string;
  urlFor: (source: WatchSource, episode: number) => string | null;
  Player: React.ComponentType<ComponentProps<typeof CustomHlsPlayer>>;
  close: () => void;
};

export function FilmSession({ animeId, storageKey, initial, sources, limit, skin, title, urlFor, Player, onStart, close }: Props) {
  const [saved, setSaved] = useState(() => readFilm(storageKey));
  const [draft, setDraft] = useState(saved ?? initial);
  const [editing, setEditing] = useState(true);
  const [selection, setSelection] = useState<FilmSave | null>(null);
  const [media, setMedia] = useState<FilmMedia[]>([]);
  const [problem, setProblem] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const failedPreload = useRef<number | null>(null);
  const [preload, setPreload] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [play, setPlay] = useState(true);
  const position = useRef(initial);
  const root = useRef<HTMLDivElement>(null);
  const transition = useRef(false);
  const lastWrite = useRef(0);
  const draftSource = sources.find(s => s.id === draft.source);
  const available = Object.keys(draftSource?.hlsEpisodes ?? draftSource?.mediaEpisodes ?? {})
    .map(Number).filter(n => n > 0 && (!limit || n <= limit) && draftSource && urlFor(draftSource, n)).sort((a,b) => a-b);
  const valid = validRange(draft.first, draft.last, available);
  const source = sources.find(s => s.id === selection?.source);
  const current = selection?.episode;
  const rows = useMemo(() => {
    if (!selection || !media.length) return [];
    const sorted = [...media].sort((a, b) => a.episode - b.episode);
    if (sorted.length === selection.last - selection.first + 1) return sorted;
    return sorted.filter(row => row.episode === current);
  }, [selection, media, current]);
  const timeline = useMemo(() => selection && rows.length ? buildFilm(rows, selection) : null, [rows, selection]);
  const complete = !!selection && rows.length === selection.last - selection.first + 1;
  const chapter = timeline?.chapters.find(c => c.episode === current);
  const video = () => root.current?.querySelector<HTMLVideoElement>('video[data-watch-active="true"]');
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(position.current));
      lastWrite.current = Date.now();
    } catch { setStorageError(true); }
  }
  useEffect(() => {
    if (!selection) return;
    const flush = () => save();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [!!selection, storageKey]);

  // The playing element supplies its own duration. A slow or missing later
  // episode must never hold up the first frame or a retry.
  const mediaRef = useRef(media);
  mediaRef.current = media;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const element = video();
    if (!element || !current) return;
    const markReady = () => setReady(true);
    if (element.readyState >= 2) markReady();
    element.addEventListener("loadeddata", markReady);
    return () => element.removeEventListener("loadeddata", markReady);
  }, [current, attempt]);
  useEffect(() => {
    if (!ready || !selection || !source || !current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const marks = selection.op || selection.ed ? filmMarks(animeId, current, signal) : Promise.resolve([]);
    void marks.then(segments => {
      if (signal.aborted) return;
      const duration = video()?.duration;
      if (duration && Number.isFinite(duration)) {
        setMedia(old => [...old.filter(m => m.episode !== current), {
          episode: current, duration, segments, opening: source.episodeMeta?.[current]?.opening ?? null,
          unseekable: old.find(m => m.episode === current)?.unseekable ?? false,
        }]);
      }
    });
    return () => controller.abort();
  }, [animeId, current, selection?.op, selection?.ed, source?.id, ready, attempt]);

  useEffect(() => {
    if (!ready || !selection || !source || !current) return;
    const controller = new AbortController();
    const { signal } = controller;
    const { first, last } = selection;
    // Keep requests bounded even when the user enters a five-digit range.
    const smallRange = last - first < 100;
    const from = smallRange ? first : current;
    const to = smallRange ? last : Math.min(last, current + 5);
    const queue: number[] = current < to ? [current + 1] : [];
    for (let n = from; n <= to; n++) if (n !== current && n !== current + 1) queue.push(n);
    async function worker() {
      while (queue.length && !signal.aborted) {
        const n = queue.shift()!;
        if (mediaRef.current.some(m => m.episode === n)) continue;
        const url = urlFor(source!, n);
        if (!url) continue;
        try {
          const row = await filmMedia(animeId, source!, n, url, signal);
          if (!signal.aborted) setMedia(old => old.some(m => m.episode === n) ? old : [...old, row]);
        } catch { /* Retry from the real video element when this episode starts. */ }
      }
    }
    void worker();
    void worker();
    return () => controller.abort();
  }, [ready, animeId, current, selection?.first, selection?.last, source?.id, attempt]);

  function start(resume: boolean) {
    if (!valid || !draftSource) return;
    const previous = selection ? position.current : saved;
    const keep = resume && previous && !previous.finished && previous.episode >= draft.first && previous.episode <= draft.last;
    const episode = keep ? previous.episode : draft.first;
    const opening = draftSource.episodeMeta?.[episode]?.opening;
    const duration = draftSource.episodeMeta?.[episode]?.durationSeconds;
    const intro = draft.op && opening?.start === 0 && duration && opening.stop > 0 && opening.stop < duration ? opening.stop : 0;
    const updated = { ...draft, episode, seconds: keep ? previous.seconds : intro, finished: false };
    const unchanged = selection && selection.source === draft.source && keep && !problem;
    if (!unchanged) {
      setReady(false);
      setAttempt(a => a + 1);
    }
    setMedia(old => source?.id === draftSource.id ? old.filter(m => m.episode >= draft.first && m.episode <= draft.last) : []);
    position.current = updated;
    save();
    failedPreload.current = null;
    setProblem(false);
    setFinished(false);
    setPlay(true);
    setSelection(updated);
    setEditing(false);
    setPreload(null);
    onStart();
    if (unchanged) void video()?.play().catch(() => undefined);
  }

  function advance() {
    if (!selection || transition.current || finished) return;
    if (selection.episode >= selection.last) return finish();
    const episode = selection.episode + 1;
    const row = media.find(m => m.episode === episode);
    const seconds = row ? buildFilm([row], selection).chapters[0]!.spans[0]!.from : 0;
    transition.current = true;
    video()?.pause();
    position.current = { ...selection, episode, seconds };
    save();
    setPlay(true);
    setReady(false);
    setPreload(null);
    setSelection(position.current);
  }

  function finish() {
    if (transition.current || finished) return;
    transition.current = true;
    video()?.pause();
    position.current = { ...position.current, finished: true };
    save();
    setFinished(true);
  }

  function seek(time: number, autoplay = !video()?.paused) {
    if (!timeline || !selection || transition.current) return;
    if (time >= timeline.total) return finish();
    const target = locateFilm(timeline, time);
    const next = { ...selection, ...target };
    const element = video();
    if (target.episode === selection.episode && element) {
      element.currentTime = target.seconds;
    } else {
      transition.current = true;
      element?.pause();
      setReady(false);
      setPlay(autoplay);
      setPreload(null);
      setSelection(next);
    }
    position.current = next;
    save();
  }

  useEffect(() => {
    transition.current = false;
  }, [selection, attempt]);

  function update(video: HTMLVideoElement, flush: boolean) {
    if (!selection || transition.current || finished || !video.dataset.watchActive || video.readyState < 1) return;
    if (!chapter || !timeline) {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const row = { episode: selection.episode, duration: video.duration, opening: source?.episodeMeta?.[selection.episode]?.opening ?? null, segments: [] };
        setMedia(old => old.some(m => m.episode === row.episode) ? old : [...old, row]);
      }
      return;
    }
    if (video.seeking) return;
    const time = video.currentTime;
    if (Number.isFinite(video.duration) && video.duration > 0 && Math.abs(chapter.duration - video.duration) > 0.001) {
      setMedia(old => old.map(row => row.episode === chapter.episode ? { ...row, duration: video.duration } : row));
      return;
    }
    if (time === 0 && selection.seconds > 0 && !video.played.length) return;
    if (!video.paused && video.readyState >= 3 && !video.seekable.length && !media.find(m => m.episode === chapter.episode)?.unseekable) {
      setMedia(old => old.map(row => row.episode === chapter.episode ? { ...row, unseekable: true } : row));
      return;
    }
    const elapsed = filmTime(chapter, time);
    if (!video.paused && elapsed >= chapter.end) {
      advance();
      return;
    }
    const span = chapter.spans.find(s => time < s.to);
    if (span && time < span.from) {
      if (!video.seekable.length || !Array.from({ length: video.seekable.length }, (_, i) => i).some(i => video.seekable.start(i) <= span.from && video.seekable.end(i) >= span.from)) {
        setMedia(old => old.map(row => row.episode === chapter.episode ? { ...row, unseekable: true } : row));
      } else {
        video.currentTime = span.from;
        return;
      }
    }
    position.current = { ...selection, seconds: time };
    if (flush || Date.now() - lastWrite.current >= 2000) save();
    if (chapter.end - elapsed < 35 && preload !== chapter.episode && failedPreload.current !== chapter.episode + 1) setPreload(chapter.episode);
  }

  function edit() {
    const element = video();
    if (element) {
      element.pause();
      update(element, true);
    }
    setDraft(position.current);
    setSaved(position.current);
    setPage(Math.floor((position.current.episode - 1) / 24));
    setAnchor(null);
    setEditing(true);
  }
  const canResume = saved && !saved.finished && saved.episode >= draft.first && saved.episode <= draft.last;
  const count = draft.last - draft.first + 1;
  const next = selection && selection.episode < selection.last ? selection.episode + 1 : null;
  const [page, setPage] = useState(() => Math.floor((draft.first - 1) / 24));
  const [anchor, setAnchor] = useState<number | null>(null);
  const max = available[available.length - 1] ?? 0;
  const pageStart = Math.min(page * 24 + 1, Math.max(1, Math.floor((max - 1) / 24) * 24 + 1));
  const pageEnd = Math.min(pageStart + 23, max);
  const cancel = () => selection ? setEditing(false) : close();
  return (
    <>
      <Dialog open={editing} onOpenChange={open => { if (!open) cancel(); }}>
        <DialogContent className="max-h-[90dvh] gap-3 overflow-y-auto rounded-3xl border-white/10 bg-[#12131f] p-4 text-white sm:max-w-[460px] sm:p-6">
          <div className="flex items-center gap-3 pr-9">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><ClapperboardIcon className="size-5"/></span>
            <div className="min-w-0">
              <DialogTitle>Как фильм</DialogTitle>
              <DialogDescription className="truncate text-xs text-white/65">{title}</DialogDescription>
            </div>
          </div>
          <Select value={draftSource?.id ?? ""} onValueChange={source => {
            setDraft({ ...draft, source });
            setAnchor(null);
            setPage(0);
          }}>
            <SelectTrigger aria-label="Озвучка" className="w-full min-w-0 rounded-xl bg-white/5 data-[size=default]:h-11">
              <span className="flex min-w-0 items-center gap-2"><MicIcon className="size-4 text-primary"/><SelectValue placeholder="Выберите озвучку" /></span>
            </SelectTrigger>
            <SelectContent className="max-h-60 rounded-xl bg-[#1a1b29] text-white">
              {sources.map(s => <SelectItem key={s.id} value={s.id}>{dubName(s.title)}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-3">
            {(["first", "last"] as const).map(key => (
              <label key={key} className="flex min-w-0 items-center justify-between gap-1 rounded-xl border border-white/15 bg-white/[.04] px-3 text-xs text-white/75 focus-within:border-primary">
                {key === "first" ? "С серии" : "По серию"}
                <input inputMode="numeric" pattern="[0-9]*" maxLength={7} value={draft[key] || ""}
                  onFocus={e => e.target.select()} onChange={event => {
                    const value = Number(event.target.value.replace(/\D/g, ""));
                    setDraft({ ...draft, [key]: value });
                    setAnchor(null);
                    if (value > 0) setPage(Math.floor((value - 1) / 24));
                  }}
                  className="h-11 w-[45%] bg-transparent text-right text-base font-semibold tabular-nums text-white outline-none"/>
              </label>
            ))}
          </div>
          {max > 0 && <div>
            <div className="mb-1 flex items-center justify-between text-xs text-white/75">
              <button aria-label="Предыдущие серии" className="grid size-9 place-items-center disabled:opacity-25" disabled={pageStart === 1} onClick={() => setPage((pageStart - 1) / 24 - 1)}><ChevronLeftIcon className="size-4"/></button>
              <span>{anchor ? "Выберите конец диапазона" : `Серии ${pageStart}–${pageEnd} из ${max}`}</span>
              <button aria-label="Следующие серии" className="grid size-9 place-items-center disabled:opacity-25" disabled={pageEnd === max} onClick={() => setPage((pageStart - 1) / 24 + 1)}><ChevronRightIcon className="size-4"/></button>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {Array.from({ length: pageEnd - pageStart + 1 }, (_, index) => {
                const n = pageStart + index;
                const edge = n === draft.first || n === draft.last;
                const inside = n >= draft.first && n <= draft.last;
                return <button key={n} disabled={!available.includes(n)} aria-label={`Серия ${n}`} aria-pressed={inside}
                  className={cn("h-9 rounded-lg text-xs font-semibold tabular-nums outline-offset-1 hover:ring-1 hover:ring-primary disabled:opacity-25", edge ? "bg-primary text-primary-foreground" : inside ? "bg-primary/20 text-rose-100" : "bg-white/5 text-white/80", n >= 10000 && "text-[10px]")}
                  onClick={() => {
                    setDraft({ ...draft, first: Math.min(anchor ?? n, n), last: Math.max(anchor ?? n, n) });
                    setAnchor(anchor === null ? n : null);
                  }}>{n}</button>;
              })}
            </div>
          </div>}
          <div className="divide-y divide-white/10">
            {(["op", "ed"] as const).map(key => (
              <label key={key} className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm">
                Пропускать {key === "op" ? "опенинг" : "эндинг"}
                <Switch checked={draft[key]} onCheckedChange={value => setDraft({ ...draft, [key]: value })}/>
              </label>
            ))}
          </div>
          {!valid && <p role="alert" className="text-sm text-rose-200">Проверьте диапазон. Все серии должны быть доступны в выбранной озвучке.</p>}
          <div className="grid gap-1">
            <Button className="min-h-11 rounded-xl" disabled={!valid} onClick={() => start(!!canResume)}>
              <PlayIcon className="size-4 fill-current" />
              {canResume ? `Продолжить · серия ${saved.episode}, ${formatTime(saved.seconds)}` : valid ? `Смотреть · ${count} ${episodeWord(count)}` : "Смотреть"}
            </Button>
            {canResume && <Button variant="ghost" className="min-h-10" disabled={!valid} onClick={() => start(false)}>С начала · {count} {episodeWord(count)}</Button>}
          </div>
        </DialogContent>
      </Dialog>
      {selection && source && (
        <section className="watch-panel flex min-w-0 flex-col gap-2">
          <header className="watch-toolbar flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-[#10101beb] p-2 text-sm text-white sm:px-3">
            <span className="shrink-0 rounded-lg bg-primary/15 px-2 py-1.5 text-xs font-bold text-primary">Серия {selection.episode}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-white/75">{dubName(source.title)}</span>
            <button onClick={edit} aria-label="Настроить просмотр как фильм" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-white/5 px-3 text-xs font-medium hover:bg-white/10">
              <ClapperboardIcon className="size-4 text-primary"/><span className="hidden sm:inline">Как фильм</span>{selection.first}–{selection.last}<ChevronDownIcon className="size-3.5"/>
            </button>
            <button aria-label="Вернуться к обычному просмотру" className="grid size-10 shrink-0 place-items-center rounded-xl hover:bg-white/10" onClick={close}><XIcon className="size-4"/></button>
          </header>
          {storageError && <p role="status" className="text-xs">Браузер запретил сохранение прогресса.</p>}
          <div className="player-box relative aspect-video overflow-hidden rounded-xl bg-black"
            ref={root} onLoadedMetadataCapture={e => update(e.target as HTMLVideoElement, false)}
            onTimeUpdateCapture={e => update(e.target as HTMLVideoElement, false)}
            onPauseCapture={e => update(e.target as HTMLVideoElement, true)}
            onSeekedCapture={e => update(e.target as HTMLVideoElement, true)}>
            {[selection.episode, ...(next && preload === selection.episode ? [next] : [])].map(n => {
              const active = n === selection.episode;
              const begin = timeline?.chapters.find(c => c.episode === n)?.spans[0]?.from ?? 0;
              return <Player key={source.id + ":" + n + ":" + attempt}
                skin={skin} mediaTitle={title + " · Серия " + n} src={urlFor(source, n)!}
                format={source.format === "mp4" ? "mp4" : "hls"} variants={source.hlsVariants?.[n] ?? null}
                isWinner={active} autoStart={active && play && !finished}
                resumeFrom={active ? selection.seconds : begin} resumeExact
                onReady={() => { if (active) setReady(true); }}
                onFailed={() => {
                  if (!active) {
                    failedPreload.current = n;
                    setPreload(null);
                  } else {
                    setProblem(true);
                    save();
                  }
                }}
                filmMode
                film={active && timeline && complete && chapter ? { timeline, episode: n, seek } : null}
                onEnded={() => { if (active) advance(); }}
              />;
            })}
            {!ready && !finished && !problem && <div role="status" className="pointer-events-none absolute inset-x-0 top-3 z-30 text-center text-xs text-white"><span className="rounded-full bg-black/70 px-3 py-1.5">Загружаем серию {selection.episode}…</span></div>}
            {(finished || problem) && <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black/85 p-2 text-center">
              <strong>{finished ? "Просмотр завершён" : "Серия " + selection.episode + " недоступна"}</strong>
              <Button onClick={() => {
                const target = finished ? { episode: selection.first, seconds: 0 } : position.current;
                position.current = { ...selection, ...target, finished: false };
                setProblem(false);
                setSelection(position.current);
                setReady(false);
                setAttempt(a => a + 1);
                setPlay(true);
                setFinished(false);
                save();
              }}>{finished ? "Смотреть сначала" : "Повторить"}</Button>
            </div>}
          </div>
        </section>
      )}
    </>
  );
}
