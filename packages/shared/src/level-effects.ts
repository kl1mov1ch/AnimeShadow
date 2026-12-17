import { z } from "zod";

export const LEVEL_EFFECTS = [
  "steel", "fire", "frost", "blood", "lightning", "forest",
  "solar", "void", "moon", "ocean", "phoenix",
] as const;
export const levelEffectSchema = z.enum(LEVEL_EFFECTS);
export type LevelEffect = z.infer<typeof levelEffectSchema>;
export const LEVEL_EFFECT_SELECTION_FROM = 1200;

export function eligibleLevelEffects(level: number): readonly LevelEffect[] {
  return LEVEL_EFFECTS.slice(0, Math.floor(Math.max(0, level) / 300) + 1);
}

export function resolveLevelEffect(level: number, selected?: LevelEffect | null): LevelEffect {
  const available = eligibleLevelEffects(level);
  if (selected && level >= LEVEL_EFFECT_SELECTION_FROM && available.includes(selected)) return selected;
  return available.at(-1) ?? "steel";
}
