import type { CSSProperties } from "react";
import {
  eligibleLevelEffects, LEVEL_EFFECT_SELECTION_FROM, LEVEL_EFFECTS, PRO_LEVEL_EFFECTS, isProLevelEffect, resolveLevelEffect, type LevelEffect,
} from "@animeshadow/shared";
import { toast } from "sonner";
import { useUpdateProfile } from "@/lib/query";
import { cn } from "@/lib/utils";
import type { LevelInfo } from "./profile-level";
import { ArtControls } from "./art-controls";
import "./level-visuals.css";

// Name, reflected light and the vertical center of each painted opening.
const premium = {
  inferno: ["Пламя ронина", "#ff542b", 64],
  crystal: ["Ледяное копьё", "#36adff", 59],
  rift: ["Разлом", "#9761ff", 54],
  lotus: ["Лотос", "#ff538c", 61],
  eclipse: ["Затмение", "#ffa12d", 60],
  oni: ["Маска они", "#e01b50", 52],
  tempest: ["Грозовой меч", "#655aff", 56],
  tides: ["Дыхание волн", "#009da9", 55],
  wings: ["Крылья зари", "#56ce98", 54],
  comet: ["Падающая звезда", "#cc61f8", 60],
} as const;

const effectNames: Record<LevelEffect, string> = {
  ...Object.fromEntries(Object.entries(premium).map(([id, data]) => [id, data[0]])) as Record<keyof typeof premium, string>,
  steel: "Стальная звезда", fire: "Пламя", frost: "Мороз", blood: "Багровая печать",
  lightning: "Гроза", forest: "Дух леса", solar: "Солнце", void: "Бездна",
  moon: "Лунный свет", ocean: "Прилив", phoenix: "Феникс",
};

export function LevelLabel({ level, selected, animated = true }: { level: number; selected?: LevelEffect | null | undefined; animated?: boolean }) {
  const effect = resolveLevelEffect(level, selected);
  const art = isProLevelEffect(effect) ? premium[effect] : null;
  const index = isProLevelEffect(effect) ? 0 : LEVEL_EFFECTS.indexOf(effect);
  return (
    <span className={cn("level-plaque", art && "level-painted", animated && "level-plaque-motion")} data-effect={effect}
      style={art ? {
        "--level-paint": `url(/celestial/levels/${effect}.webp)`,
        "--energy": art[1], "--number-y": art[2] + "%",
      } as CSSProperties : undefined} role="img" aria-label={`Уровень ${level}`} title={`Уровень ${level} · ${effectNames[effect]}`}>
      {art ? <span className="painted-level" aria-hidden>
        <i /><i /><i />
      </span> : <span className="level-plaque-art" aria-hidden style={{
        "--level-art-x": `${(index % 4) * 100 / 3}%`,
        "--level-art-y": `${Math.floor(index / 4) * 50}%`,
      } as CSSProperties} />}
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

export function LevelEffectPicker({ level, selected, pro }: { level: number; selected?: LevelEffect | null | undefined; pro: boolean }) {
  const update = useUpdateProfile();
  const option = (effect: LevelEffect | null, locked = false) => {
    const active = (selected ?? null) === effect;
    return <button key={effect ?? "auto"} type="button" className="level-choice" aria-pressed={active}
      disabled={locked || update.isPending}
      onClick={() => !active && update.mutate({ levelEffect: effect }, { onError: () => toast.error("Не удалось сохранить эффект") })}>
      <LevelLabel level={level} selected={effect} animated={!locked} />
      <span>{effect ? effectNames[effect] : "По уровню"}</span>
    </button>;
  };
  return <div className="space-y-3 text-xs">
    <ArtControls />
    <div className="level-choices">{option(null)}
      {level >= LEVEL_EFFECT_SELECTION_FROM && eligibleLevelEffects(level).map(id => option(id))}
    </div>
    <div className="flex items-center gap-2"><strong className="rounded-md bg-amber-300/10 px-2 py-1 text-amber-300">PRO</strong>
      <span>{pro ? "10 рамок для любого уровня" : "Рамки доступны с активной подпиской"}</span>
    </div>
    <div className="level-choices">{PRO_LEVEL_EFFECTS.map(id => option(id, !pro))}</div>
  </div>;
}
