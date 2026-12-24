import type { CSSProperties } from "react";
import {
  eligibleLevelEffects, LEVEL_EFFECT_SELECTION_FROM, LEVEL_EFFECTS, PRO_LEVEL_EFFECTS, isProLevelEffect, resolveLevelEffect, type LevelEffect,
} from "@animeshadow/shared";
import { toast } from "sonner";
import { useUpdateProfile } from "@/lib/query";
import { cn } from "@/lib/utils";
import type { LevelInfo } from "./profile-level";
import "./level-visuals.css";

// Name, enamel, highlight and the silhouette of a single mirrored wing.
const premium = {
  inferno: ["Пламя ронина", "#ff542b", "#ffdf85", "M18 34Q0 32 6 13L10 22Q8 10 16 6Q12 17 20 20L17 13Q29 19 18 34Z"],
  crystal: ["Ледяное копьё", "#36adff", "#d1ffff", "M19 36L2 17L11 21L10 5L19 19L25 12Z"],
  rift: ["Разлом", "#9761ff", "#edbcff", "M17 37L1 22L10 23L4 5L23 24L15 22Z"],
  lotus: ["Лотос", "#ff538c", "#ffe4fa", "M20 35Q5 35 1 22L11 25Q3 16 13 7Q22 12 18 25L24 15Q29 29 20 35Z"],
  eclipse: ["Затмение", "#ffa12d", "#fff1ae", "M26 36A15 15 0 1 1 24 9A14 14 0 0 0 26 36Z"],
  oni: ["Маска они", "#e01b50", "#ffb18e", "M16 36L4 26L2 4Q8 17 23 19L17 23L6 19L15 28L24 24Z"],
  tempest: ["Грозовой меч", "#655aff", "#94f6ff", "M17 38L1 21L11 22L3 6L20 16L13 16L27 27L14 25Z"],
  tides: ["Дыхание волн", "#009da9", "#8affee", "M25 35C0 42 -5 9 14 13Q23 15 15 22Q16 16 11 19Q5 28 25 25L13 30Z"],
  wings: ["Крылья зари", "#56ce98", "#edffca", "M24 36L10 31L16 30L3 23L14 25L2 14L15 20L6 6L24 19Z"],
  comet: ["Падающая звезда", "#cc61f8", "#fff2fe", "M13 8L16 19L27 23L16 26L13 38L10 26L0 23L10 19Z"],
} as const;

const effectNames: Record<LevelEffect, string> = {
  ...Object.fromEntries(Object.entries(premium).map(([id, data]) => [id, data[0]])) as Record<keyof typeof premium, string>,
  steel: "Стальная звезда", fire: "Пламя", frost: "Мороз", blood: "Багровая печать",
  lightning: "Гроза", forest: "Дух леса", solar: "Солнце", void: "Бездна",
  moon: "Лунный свет", ocean: "Прилив", phoenix: "Феникс",
};

export function LevelLabel({ level, selected, animated = false }: { level: number; selected?: LevelEffect | null | undefined; animated?: boolean }) {
  const effect = resolveLevelEffect(level, selected);
  const art = isProLevelEffect(effect) ? premium[effect] : null;
  const index = isProLevelEffect(effect) ? 0 : LEVEL_EFFECTS.indexOf(effect);
  return (
    <span className={cn("level-plaque", animated && "level-plaque-motion")} data-effect={effect} role="img" aria-label={`Уровень ${level}`} title={`Уровень ${level} · ${effectNames[effect]}`}>
      {art ? <svg className="pro-level-art" aria-hidden viewBox="0 0 88 52" style={{ "--ink": art[1], "--flash": art[2] } as CSSProperties}>
        <path d="M7 29L20 16H68L81 29L68 42H20Z" fill="#100e20" stroke={art[1]} />
        <path d="M18 21L29 17H59L70 21M20 36L30 40H58L68 36" stroke={art[2]} fill="none" />
        {[false, true].map(mirror => <g key={String(mirror)} transform={mirror ? "translate(88 0) scale(-.86 1)" : "scale(.86 1)"}>
          <g className="pro-level-wing">
            <path d={art[3]} fill={art[1]} stroke={art[2]} strokeWidth=".85" />
            <path d="M18 33L9 22L19 27L23 23Z" fill={art[2]} />
          </g>
          <path d="M17 29L22 24L27 29L22 34Z" fill="#14111f" stroke={art[1]} />
          <circle cx="22" cy="29" r="1.7" fill={art[2]} />
        </g>)}
        <path d="M34 14L44 7L54 14L44 20Z" fill="#171225" stroke={art[1]} />
        <path d="M36 14L43 11L41 15L48 12L45 17L51 14" stroke={art[2]} strokeWidth="1.25" fill="none" />
      </svg> : <span className="level-plaque-art" aria-hidden style={{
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
    <div className="level-choices">{option(null)}
      {level >= LEVEL_EFFECT_SELECTION_FROM && eligibleLevelEffects(level).map(id => option(id))}
    </div>
    <div className="flex items-center gap-2"><strong className="rounded-md bg-amber-300/10 px-2 py-1 text-amber-300">PRO</strong>
      <span>{pro ? "10 рамок для любого уровня" : "Рамки доступны с активной подпиской"}</span>
    </div>
    <div className="level-choices">{PRO_LEVEL_EFFECTS.map(id => option(id, !pro))}</div>
  </div>;
}
