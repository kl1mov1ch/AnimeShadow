import { useState } from "react";
import { PauseIcon, PlayIcon, RotateCcwIcon, RotateCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useKodikBridge } from "@/lib/kodik-bridge";
import { clockLabel } from "@/lib/player-clock";

export function KodikControls({ frame }: { frame: HTMLIFrameElement }) {
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const kodik = useKodikBridge(frame, {
    onStarted: () => { setStarted(true); setPlaying(true); },
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    onDuration: (seconds) => setDuration(Math.max(0, seconds)),
    onTime: (seconds) => {
      setPosition(Math.max(0, seconds));
      if (seconds > 0) setStarted(true);
    },
    onSeek: (seconds) => { if (seconds != null) setPosition(Math.max(0, seconds)); },
  });
  const maximum = Math.max(1, Math.floor(duration));
  const canSeek = started && duration > 0;
  const displayed = Math.min(maximum, preview ?? position);
  const seek = (seconds: number) => {
    if (!canSeek) return;
    const target = Math.max(0, Math.min(maximum, seconds));
    kodik.seek(target);
    setPosition(target);
    setPreview(null);
  };

  return (
    <div aria-label="Управление Kodik" role="group" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-b-xl border border-t-0 border-primary/25 bg-gradient-to-r from-[#291621] via-[#181423] to-[#13111c] px-3 py-2 text-[#ffe0e8]">
      <div className="flex shrink-0 items-center gap-1">
        <Button type="button" size="icon-sm" variant="ghost" disabled={!canSeek} onClick={() => seek(position - 10)} aria-label="Назад на 10 секунд" title="Назад на 10 секунд">
          <RotateCcwIcon />
        </Button>
        <Button type="button" size="icon-sm" disabled={!started} onClick={playing ? kodik.pause : kodik.play} aria-label={playing ? "Пауза" : "Воспроизвести"}>
          {playing ? <PauseIcon /> : <PlayIcon />}
        </Button>
        <Button type="button" size="icon-sm" variant="ghost" disabled={!canSeek} onClick={() => seek(position + 10)} aria-label="Вперёд на 10 секунд" title="Вперёд на 10 секунд">
          <RotateCwIcon />
        </Button>
      </div>
      <Slider className="h-8 min-w-20 flex-1" max={maximum} value={[displayed]} disabled={!canSeek}
        aria-label="Перемотка Kodik"
        onValueChange={([seconds]) => setPreview(seconds ?? null)}
        onValueCommit={([seconds]) => { if (seconds != null) seek(seconds); }}
        onPointerCancel={() => setPreview(null)}
        onBlur={() => setPreview(null)}
      />
      <span className="shrink-0 text-xs tabular-nums text-[#e1c4d2]">{clockLabel(displayed)} / {clockLabel(duration)}</span>
    </div>
  );
}
