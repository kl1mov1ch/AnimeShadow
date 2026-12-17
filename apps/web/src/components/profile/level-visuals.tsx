import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { LevelInfo } from "./profile-level";
import "./level-visuals.css";

export function LevelLabel({ level }: { level: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums">
      <span className="text-primary">{level}</span> уровень
    </span>
  );
}

export function LevelBadge({ info, size = 56, className, animated = size >= 48 }: {
  info: LevelInfo; size?: number; className?: string; animated?: boolean;
}) {
  const { tier, level } = info;
  const icon = Math.floor(tier.grade / 3);
  const title = `Уровень ${level} · ${tier.name} · ${tier.anime}`;
  return (
    <span role="img" aria-label={title} title={title}
      className={cn("rank-emblem", animated && "rank-emblem-motion", className)}
      style={{ width: size, height: size, "--rank-color": tier.colors[1] } as CSSProperties}>
      {size >= 36 && <span className="rank-art" style={{
        backgroundImage: `url(/celestial/${tier.grade % 3 === 0 && level < 500 ? "sigils" : "medals"}.png)`,
        backgroundPosition: `${(icon % 3) * 50}% ${icon > 2 ? 100 : 0}%`,
      }} />}
      <span className={cn("rank-number", size < 36 && "rank-number-small")} style={{
        fontSize: Math.max(9, Math.min(16, size * (size < 36 ? .4 : .245))),
      }}>{level}</span>
    </span>
  );
}

export function LevelBar({ info, labels = true, className }: { info: LevelInfo; labels?: boolean; className?: string }) {
  const percent = Math.round(Math.max(0, Math.min(1, info.progress)) * 100);
  const maxed = info.ceiling === info.floor;
  const remaining = Math.max(0, info.ceiling - info.xp);
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <div role="progressbar" aria-label="Опыт до следующего уровня" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={percent} className="rank-track" style={{ "--rank-color": info.tier.colors[1] } as CSSProperties}>
        <div key={info.level} style={{ width: percent + "%" }} />
      </div>
      {labels && <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] tabular-nums">
        <span className="font-semibold">{info.xp.toLocaleString("ru-RU")} XP · {percent}%</span>
        <span className="text-muted-foreground">{maxed ? "Максимальный уровень" : `Ещё ${remaining.toLocaleString("ru-RU")} XP до ур. ${info.level + 1}`}</span>
      </div>}
    </div>
  );
}
