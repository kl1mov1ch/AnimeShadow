import { z } from "zod";

export const LEVEL_EFFECTS = [
  "steel", "fire", "frost", "blood", "lightning", "forest",
  "solar", "void", "moon", "ocean", "phoenix",
] as const;
export const PRO_LEVEL_EFFECTS = [
  "inferno", "crystal", "rift", "lotus", "eclipse", "oni", "tempest", "tides", "wings", "comet",
] as const;
export const levelEffectSchema = z.enum([...LEVEL_EFFECTS, ...PRO_LEVEL_EFFECTS]);
export type LevelEffect = z.infer<typeof levelEffectSchema>;
export const LEVEL_EFFECT_SELECTION_FROM = 300;

export function eligibleLevelEffects(level: number): readonly LevelEffect[] {
  return LEVEL_EFFECTS.slice(0, Math.floor(Math.max(0, level) / 300) + 1);
}

export function isProLevelEffect(effect: LevelEffect): effect is typeof PRO_LEVEL_EFFECTS[number] {
  return PRO_LEVEL_EFFECTS.some(id => id === effect);
}

export function visibleLevelEffect(value: unknown, pro: boolean) {
  const effect = levelEffectSchema.safeParse(value).data;
  return effect && (pro || !isProLevelEffect(effect)) ? effect : null;
}

export function resolveLevelEffect(level: number, selected?: LevelEffect | null): LevelEffect {
  if (selected && isProLevelEffect(selected)) return selected;
  const available = eligibleLevelEffects(level);
  if (selected && level >= LEVEL_EFFECT_SELECTION_FROM && available.includes(selected)) return selected;
  return available.at(-1) ?? "steel";
}
