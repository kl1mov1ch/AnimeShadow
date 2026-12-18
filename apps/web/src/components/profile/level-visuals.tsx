import type { CSSProperties } from "react";
import {
  eligibleLevelEffects, LEVEL_EFFECT_SELECTION_FROM, LEVEL_EFFECTS, resolveLevelEffect, type LevelEffect,
} from "@animeshadow/shared";
import { toast } from "sonner";
import { useUpdateProfile } from "@/lib/query";
import { cn } from "@/lib/utils";
import type { LevelInfo } from "./profile-level";
import "./level-visuals.css";

const effectNames: Record<LevelEffect, string> = {
  steel: "Стальная звезда", fire: "Пламя", frost: "Мороз", blood: "Багровая печать",
  lightning: "Гроза", forest: "Дух леса", solar: "Солнце", void: "Бездна",
  moon: "Лунный свет", ocean: "Прилив", phoenix: "Феникс",
};

export function LevelLabel({ level, selected, animated = false }: { level: number; selected?: LevelEffect | null | undefined; animated?: boolean }) {
  const effect = resolveLevelEffect(level, selected);
  const index = LEVEL_EFFECTS.indexOf(effect);
  return (
    <span className={cn("level-plaque", animated && "level-plaque-motion")} data-effect={effect} role="img" aria-label={`Уровень ${level}`} title={`Уровень ${level} · ${effectNames[effect]}`}>
      <span className="level-plaque-art" aria-hidden style={{
        "--level-art-x": `${(index % 4) * 100 / 3}%`,
        "--level-art-y": `${Math.floor(index / 4) * 50}%`,
      } as CSSProperties} />
      {animated && <span className="level-sparks" aria-hidden><i /><i /><i /></span>}
      <span className="level-plaque-text">{level}</span>
    </span>
  );
}

export function LevelBadge({ info, size = 56, className, animated = size >= 48, selected }: {
  info: LevelInfo; size?: number; className?: string; animated?: boolean; selected?: LevelEffect | null | undefined;
}) {
  const { tier, level } = info;
  const icon = Math.floor(tier.grade / 3);
  const effect = resolveLevelEffect(level, selected);
  const title = `Уровень ${level} · ${tier.name} · ${tier.anime}`;
  return (
    <span role="img" aria-label={title} title={title} data-effect={effect}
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

export function LevelExperience({ info, className }: { info: LevelInfo; className?: string }) {
  const number = (value: number) => value.toLocaleString("ru-RU");
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs tabular-nums", className)}>
      <strong className="font-semibold">{number(info.xp)} XP</strong>
      <span className="text-muted-foreground">
        {info.floor === info.ceiling
          ? "Максимальный уровень"
          : `Ещё ${number(Math.max(0, info.ceiling - info.xp))} XP до уровня ${info.level + 1}`}
      </span>
    </p>
  );
}

export function LevelEffectPicker({ level, selected }: { level: number; selected?: LevelEffect | null | undefined }) {
  const update = useUpdateProfile();
  if (level < LEVEL_EFFECT_SELECTION_FROM) return <p className="text-xs text-muted-foreground">Выбор эффекта откроется на уровне {LEVEL_EFFECT_SELECTION_FROM}.</p>;
  const available = eligibleLevelEffects(level);
  return (
    <label className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground">Эффект уровня</span>
      <select value={selected && available.includes(selected) ? selected : ""} disabled={update.isPending}
        className="min-h-9 max-w-full rounded-lg border border-border bg-card px-2 text-foreground"
        onChange={(event) => {
          const value = available.find((effect) => effect === event.target.value) ?? null;
          update.mutate({ levelEffect: value }, { onError: () => toast.error("Не удалось сохранить эффект") });
        }}>
        <option value="">По уровню</option>
        {available.map((effect) => <option key={effect} value={effect}>{effectNames[effect]}</option>)}
      </select>
    </label>
  );
}
