import type { Cosmetic, MyProfile } from "@animeshadow/shared";
import {
  PROFILE_TITLES,
  cosmeticUnlocked,
  levelOf,
} from "@animeshadow/shared";
import { LockIcon } from "lucide-react";
import { useMemo } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useT } from "@/i18n";
import {
  profileCosmeticContext,
  requirementProgress,
  requirementText,
} from "@/lib/cosmetics";
import { useAchievements, useUpdateProfile } from "@/lib/query";
import { cn } from "@/lib/utils";
import { ProfileTitleBadge } from "./profile-cosmetics";


export function CosmeticsPicker({ profile }: { profile: MyProfile }) {
  const t = useT();
  const update = useUpdateProfile();
  const { data: achievements } = useAchievements();
  const level = useMemo(() => levelOf(profile).level, [profile]);
  const has = profileCosmeticContext(profile, level);
  const titles = [...(PROFILE_TITLES as readonly Cosmetic[])].sort(
    (a, b) =>
      Number(cosmeticUnlocked([b], b.id, has)) -
      Number(cosmeticUnlocked([a], a.id, has)),
  );
  const openTitles = titles.filter((f) => cosmeticUnlocked([f], f.id, has)).length;

  return (
    <div className="flex flex-col gap-7">
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">{t("profile.cosmetics.titles")}</h3>
          <span className="text-xs tabular-nums text-muted-foreground">
            открыто {openTitles} из {titles.length}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={update.isPending}
            onClick={() => update.mutate({ profileTitle: null })}
            className={cn(
              "rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60",
              profile.profileTitle == null
                ? "border-primary bg-primary/15 text-primary"
                : "border-[var(--accent-line-soft)] text-muted-foreground hover:border-primary/50 hover:text-foreground",
            )}
          >
            {t("profile.cosmetics.noneTitle")}
          </button>
          {titles.map((title) => {
            const unlocked = cosmeticUnlocked([title], title.id, has);
            const selected = profile.profileTitle === title.id;
            const progress = unlocked
              ? null
              : requirementProgress(title, level, achievements, has);
            return (
              <Tooltip key={title.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={!unlocked || update.isPending}
                    onClick={() => update.mutate({ profileTitle: title.id })}
                    aria-pressed={selected}
                    className={cn(
                      "relative rounded-full p-0.5 transition-opacity",
                      selected &&
                        "ring-2 ring-primary ring-offset-2 ring-offset-background",
                      // A locked one leaves room for its lock: it never sits on the name.
                      !unlocked && "cursor-not-allowed pr-3 opacity-45",
                    )}
                  >
                    <ProfileTitleBadge title={title.id} tip={false} />
                    {!unlocked && (
                      <span className="absolute -top-1 right-0 grid size-4 place-items-center rounded-full bg-card text-muted-foreground ring-1 ring-border">
                        <LockIcon className="size-2.5" />
                      </span>
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-56">
                  <span className="flex flex-col gap-0.5">
                    <span className="text-xs opacity-80">
                      {requirementText(title, t as never)}
                    </span>
                    {progress && !unlocked && (
                      <span className="text-[11px] tabular-nums opacity-70">
                        {progress.current} из {progress.target}
                      </span>
                    )}
                  </span>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </section>
    </div>
  );
}
