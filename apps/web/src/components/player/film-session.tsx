import type { WatchSource } from "@animeshadow/shared";
import { useEffect, useRef, useState, useMemo, type ComponentProps } from "react";
import { PlayIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dubName } from "@/lib/playback-sources";
import { buildFilm, filmTime, locateFilm, readFilm, validRange, type FilmMedia, type FilmSave, type FilmTimeline } from "@/lib/film-timeline";
import { filmMedia } from "@/lib/film-media";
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

type Props = {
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

export function FilmSession({ animeId, storageKey, initial, sources, limit, skin, title, urlFor, Player, close }: Props) {
  const [saved, setSaved] = useState(() => readFilm(storageKey));
  const [draft, setDraft] = useState(saved ?? initial);
  const [editing, setEditing] = useState(true);
  const [selection, setSelection] = useState<FilmSave | null>(null);
  const [media, setMedia] = useState<FilmMedia[]>([]);
  const [problem, setProblem] = useState("");
  const [storageError, setStorageError] = useState(false);
  const failedPreload = useRef<number | null>(null);
  const [preload, setPreload] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [loading, setLoading] = useState(0);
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
  const timeline = useMemo(() => selection && media.length ? buildFilm(media, selection) : null, [media, selection]);
  const chapter = timeline?.chapters.find(c => c.episode === selection?.episode);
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

  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function start(resume: boolean) {
    if (!valid || !draftSource) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setProblem("");
    const previous = selection ? position.current : saved;
    const keep = resume && previous && !previous.finished && previous.episode >= draft.first && previous.episode <= draft.last;
    const episode = keep ? previous.episode : draft.first;
    const next = { ...draft, episode, seconds: keep ? previous.seconds : 0, finished: false };
    const rows: FilmMedia[] = [];
    let cursor = draft.first;
    setLoading(1);
    const worker = async () => {
      while (cursor <= draft.last && !controller.signal.aborted) {
        const n = cursor++;
        const cached = source?.id === draftSource.id && media.find(m => m.episode === n);
        try {
          rows[n - draft.first] = cached || await filmMedia(animeId, draftSource, n, urlFor(draftSource, n)!, controller.signal);
          if (!controller.signal.aborted) setLoading(rows.filter(Boolean).length + 1);
        } catch {
          if (controller.signal.aborted) return;
          controller.abort();
          setLoading(0);
          setProblem(`Серия ${n} · не удалось получить длительность. Повторите или измените диапазон.`);
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (controller.signal.aborted) return;
    const plan = buildFilm(rows, next);
    const c = plan.chapters[episode - next.first]!;
    const adjusted = locateFilm(plan, filmTime(c, next.seconds));
    const updated = { ...next, ...adjusted };
    position.current = updated;
    save();
    setLoading(0);
    setFinished(false);
    setPlay(true);
    failedPreload.current = null;
    setMedia(rows);
    setSelection(updated);
    setEditing(false);
    setPreload(null);
    setAttempt(a => a + 1);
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
    if (!selection || !chapter || !timeline || transition.current || finished || !video.dataset.watchActive || video.readyState < 1) return;
    if (video.seeking) return;
    const time = video.currentTime;
    if (Number.isFinite(video.duration) && video.duration > 0 && Math.abs(chapter.duration - video.duration) > 0.001) {
      setMedia(old => old.map(row => row.episode === chapter.episode ? { ...row, duration: video.duration } : row));
      return;
    }
    if (time === 0 && selection.seconds > 0 && !video.played.length) return;
    if (!video.paused && video.readyState >= 3 && !video.seekable.length && !media[chapter.episode - selection.first]?.unseekable) {
      setMedia(old => old.map(row => row.episode === chapter.episode ? { ...row, unseekable: true } : row));
      return;
    }
    const elapsed = filmTime(chapter, time);
    if (!video.paused && elapsed >= chapter.end) {
      seek(chapter.end, true);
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
    setProblem("");
    setSelection(position.current);
    setEditing(true);
  }
  const inputStyle = "min-h-11 w-full min-w-0 rounded-xl border border-white/15 bg-[#191724] px-3 text-base text-white focus:border-primary";
  const canResume = saved && !saved.finished && saved.episode >= draft.first && saved.episode <= draft.last;
  const count = draft.last - draft.first + 1;
  const next = chapter && selection && chapter.episode < selection.last ? chapter.episode + 1 : null;
  const unavailable = timeline?.chapters.filter(c => c.missing.length);
  return (
    <section className="watch-panel min-w-0 space-y-2 rounded-2xl border border-white/10 bg-[#10101b] p-2 text-sm text-white sm:p-3">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="inline-flex items-center gap-2 px-1 font-bold"><PlayIcon className="size-4 fill-primary text-primary"/>Как фильм <span className="text-xs text-amber-300">PRO</span></h3>
        {!editing && selection && <span className="min-w-0 flex-1 truncate text-xs text-white/80">Серия {selection.episode} · {dubName(source?.title ?? "")}</span>}
        {!editing && <Button variant="outline" onClick={edit}>Серии {selection?.first}–{selection?.last} · Изменить</Button>}
        <button aria-label="Вернуться к обычному просмотру" className="ml-auto grid size-11 place-items-center rounded-full hover:bg-white/10" onClick={close}><XIcon className="size-5"/></button>
      </header>
      {editing && <>
        <fieldset disabled={!!loading} className="grid min-w-0 grid-cols-2 gap-3 p-1 sm:grid-cols-4">
          <label className="col-span-2 min-w-0 space-y-1">Озвучка
            <select className={inputStyle} value={draft.source} onChange={event => setDraft({ ...draft, source: event.target.value })}>
              {!draftSource && <option disabled value={draft.source}>Озвучка недоступна</option>}
              {sources.map(s => <option key={s.id} value={s.id}>{dubName(s.title)}</option>)}
            </select>
          </label>
          {(["first", "last"] as const).map(key => (
            <label key={key} className="min-w-0 space-y-1">{key === "first" ? "С серии" : "По серию"}
              <select className={inputStyle} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: Number(event.target.value) })}>
                {!available.includes(draft[key]) && <option value={draft[key]} disabled>{draft[key]} · нет</option>}
                {available.map(n => <option key={n}>{n}</option>)}
              </select>
            </label>
          ))}
          <p className="col-span-full text-xs text-white/80">{valid ? `Выбрано серий · ${count}` : "Проверьте порядок и доступность всех серий"}{available.length > 0 && ` · Границы озвучки ${available[0]}–${available[available.length - 1]}`}</p>
          {(["op", "ed"] as const).map(key => (
            <label key={key} className="col-span-2 flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl bg-white/5 px-3">
              Пропускать {key === "op" ? "опенинг" : "эндинг"}
              <input type="checkbox" className="size-5 accent-primary" checked={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.checked })}/>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          {loading ? <Button onClick={() => { request.current?.abort(); setLoading(0); }}>Отменить · {Math.min(loading, count)} из {count}</Button> : <>
            {canResume && <Button disabled={!valid} onClick={() => void start(true)}>Продолжить · {saved.episode} серия, {formatTime(saved.seconds)}</Button>}
            <Button disabled={!valid} variant={canResume ? "outline" : "default"} onClick={() => void start(false)}>{saved ? "Начать заново" : "Смотреть"}</Button>
            {selection && <Button variant="ghost" onClick={() => setEditing(false)}>Отмена</Button>}
          </>}
          <span className="text-xs text-white/65">Прогресс в этом браузере</span>
        </div>
      </>}
      {storageError && <p role="status">Браузер запретил сохранение. Прогресс доступен до закрытия страницы.</p>}
      {problem && <p role="alert" className="p-2 text-rose-200">{problem}</p>}
      {!editing && chapter && timeline && selection && source && (
        <>
          <div className="player-box relative aspect-video overflow-hidden rounded-xl bg-black"
            ref={root} onTimeUpdateCapture={e => update(e.target as HTMLVideoElement, false)}
            onPauseCapture={e => update(e.target as HTMLVideoElement, true)}
            onSeekedCapture={e => update(e.target as HTMLVideoElement, true)}>
            {[chapter.episode, ...(next && preload === chapter.episode ? [next] : [])].map(n => {
              const active = n === chapter.episode;
              const begin = timeline.chapters[n - selection.first]!.spans[0]!.from;
              return <Player key={source.id + ":" + n + ":" + attempt}
                skin={skin} mediaTitle={title + " · Серия " + n} src={urlFor(source, n)!}
                format={source.format === "mp4" ? "mp4" : "hls"} variants={source.hlsVariants?.[n] ?? null}
                isWinner={active} autoStart={active && play && !finished}
                resumeFrom={active ? selection.seconds : begin} resumeExact
                onReady={() => {}}
                onFailed={() => {
                  if (!active) {
                    failedPreload.current = n;
                    setPreload(null);
                  } else {
                    setProblem("Не загрузилась серия " + n + ". Можно повторить с того же места или изменить озвучку.");
                    save();
                  }
                }}
                film={active ? { timeline, episode: n, seek } : null}
                onEnded={() => { if (active) seek(chapter.end, true); }}
              />;
            })}
            {(finished || problem) && <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black/85 p-2 text-center">
              <strong>{finished ? "Просмотр завершён" : "Серия " + chapter.episode + " недоступна"}</strong>
              <Button onClick={() => {
                const target = finished ? locateFilm(timeline, 0) : position.current;
                position.current = { ...selection, ...target, finished: false };
                setProblem("");
                setSelection(position.current);
                setAttempt(a => a + 1);
                setPlay(true);
                setFinished(false);
                save();
              }}>{finished ? "Смотреть сначала" : "Повторить"}</Button>
            </div>}
          </div>
          <div className="px-1 text-xs text-white/75">Серии {selection.first}–{selection.last} · {formatTime(timeline.total)}
            {!!unavailable?.length && <details className="mt-1">
              <summary className="cursor-pointer text-amber-200">Пропуск частично недоступен · {unavailable.length} сер.</summary>
              <p className="max-h-24 overflow-auto">{unavailable.map(c => `Серия ${c.episode} — ${c.missing.map(k => k === "op" ? "опенинг" : "эндинг").join(", ")}`).join(" · ")}</p>
            </details>}
          </div>
        </>
      )}
    </section>
  );
}
