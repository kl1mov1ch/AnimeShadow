import type { PublicProfile } from "@animeshadow/shared";
import { SHADOW_AVATAR_FRAMES, cosmeticUnlocked } from "@animeshadow/shared";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckIcon,
  CircleUserRoundIcon,
  LockKeyholeIcon,
  PauseIcon,
  PlayIcon,
  SearchIcon,
} from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/hooks/use-auth";
import { useT } from "@/i18n";
import { SHADOW_FRAMES, shadowFrame } from "@/lib/avatar-frames";
import {
  frameCosmetic,
  profileCosmeticContext,
  requirementText,
} from "@/lib/cosmetics";
import { imageSrc } from "@/lib/format";
import { useUpdateProfile } from "@/lib/query";
import { cn } from "@/lib/utils";
import { ShadowAvatarFrame } from "./shadow-avatar-frame";
import { ArtControls } from "./art-controls";
import "./avatar-frame-gallery.css";

type GalleryProps = { profile: PublicProfile; own?: boolean; className?: string };
const FRAME_COLLECTIONS = [
  { id: "all", name: "Все" },
  { id: "winter", name: "Новый год" },
  { id: "anime", name: "Аниме" },
  { id: "brand", name: "AnimeShadow" },
  { id: "halloween", name: "Хэллоуин" },
  { id: "award", name: "Награды" },
] as const;
type CollectionFilter = (typeof FRAME_COLLECTIONS)[number]["id"];

/** Public discovery and local preview; opening this never changes a profile. */
export function AvatarFrameGallery({ profile, own = false, className }: GalleryProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className={className}>
          <CircleUserRoundIcon data-icon="inline-start" />
          Рамки аватара
        </Button>
      </DialogTrigger>
      <DialogContent className="avatar-frame-dialog gap-3 sm:max-w-[840px]">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Рамки AnimeShadow</DialogTitle>
          <DialogDescription className="sr-only">Выберите рамку для примерки</DialogDescription>
        </DialogHeader>
        <AvatarFrameCollection key={profile.id} profile={profile} own={own} />
      </DialogContent>
    </Dialog>
  );
}

/** Also embedded in the profile studio, without creating a nested dialog. */
export function AvatarFrameCollection({
  profile,
  own = false,
  className,
}: GalleryProps) {
  const { user, updateUser } = useAuth();
  const t = useT();
  const client = useQueryClient();
  const update = useUpdateProfile();
  const saved =
    "selectedAvatarFrame" in profile && typeof profile.selectedAvatarFrame === "string"
      ? profile.selectedAvatarFrame
      : profile.avatarFrame;
  const [previewId, setPreviewId] = useState(
    () => shadowFrame(saved)?.id ?? "shadow-standard",
  );
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [collection, setCollection] = useState<CollectionFilter>("all");
  const [search, setSearch] = useState("");
  const [access, setAccess] = useState("all");
  const reducedMotion = useReducedMotion();
  const selected = shadowFrame(previewId) ?? SHADOW_FRAMES[0];
  const owner = own && user?.id === profile.id;
  const context = profileCosmeticContext(profile);
  const rule = frameCosmetic(selected.id);
  const awardPlace = rule?.weeklyWatch
    ? profile.weeklyWatchAward?.place
    : rule?.monthlyWatch
      ? profile.monthlyWatchAward?.place
      : null;
  const awardFrame = Boolean(rule?.weeklyWatch || rule?.monthlyWatch);
  const previewPlace = awardFrame ? (awardPlace ?? 1) : undefined;
  const requirement = rule ? requirementText(rule, t as never) : selected.requirement;
  const available = cosmeticUnlocked(SHADOW_AVATAR_FRAMES, selected.id, context);
  const worn = profile.avatarFrame === selected.id;
  const normalizedSearch = search.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
  const visibleFrames = SHADOW_FRAMES.map(frame => ({
    frame,
    unlocked: cosmeticUnlocked(SHADOW_AVATAR_FRAMES, frame.id, context),
  })).filter(({frame, unlocked}) =>
    (collection === "all" || frame.category === collection) &&
    (access === "all" || unlocked === (access === "open")) &&
    frame.name.toLocaleLowerCase("ru").replaceAll("ё", "е").includes(normalizedSearch)
  );
  function resetFilters() {
    setAccess("all");
    setSearch("");
    setCollection("all");
  }

  function save(frame: string | null) {
    if (!owner || update.isPending) return;
    if (frame && !cosmeticUnlocked(SHADOW_AVATAR_FRAMES, frame, context)) return;
    update.mutate(
      { avatarFrame: frame },
      {
        onSuccess: (data) => {
          updateUser({ avatarFrame: data.avatarFrame });
          setPreviewId(shadowFrame(data.avatarFrame)?.id ?? "shadow-standard");
          if (data.username)
            void client.invalidateQueries({ queryKey: ["profile", data.username] });
          void client.invalidateQueries({ queryKey: ["profile", "by-id", data.id] });
          toast.success(frame ? "Рамка надета" : "Рамка снята");
        },
        onError: (error) =>
          toast.error(
            error.message || "Не удалось сохранить рамку. Попробуйте ещё раз.",
          ),
      },
    );
  }

  return (
    <section className={cn("frame-room", className)} aria-label="Рамки аватара"
      style={{ "--tint": selected.accent } as CSSProperties}>
      <div className="frame-room__fit">
        <div className="frame-room__face">
          <ShadowAvatarFrame frame={selected.id} size={84} animated={("painted" in selected || motionEnabled) && !reducedMotion} place={previewPlace}>
            <ProfileFace profile={profile} size={84} />
          </ShadowAvatarFrame>
        </div>
        <div className="min-w-0" aria-live="polite">
          <strong className="block text-sm leading-tight sm:text-lg">{selected.name}</strong>
          <div className="frame-room__detail">
            {available ? selected.description : requirement}
            {!available && rule?.watchAnime && <span> · {context.animeQualifiedEpisodes?.[rule.watchAnime.animeId] ?? 0} / {rule.watchAnime.requiredEpisodes} сер.</span>}
          </div>
          <div className="mt-2 flex items-center gap-2">
            {owner && available && <Button type="button" size="sm" disabled={worn || update.isPending}
              onClick={() => save(selected.id)}>
              {update.isPending ? <Spinner /> : <CheckIcon />}{worn ? "Надета" : "Применить"}
            </Button>}
            {!available && <span className="flex items-center gap-1 text-xs text-muted-foreground"><LockKeyholeIcon size={13} />Закрыта</span>}
            {!reducedMotion && !("painted" in selected) && <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full bg-background/60" aria-label={motionEnabled ? "Остановить анимацию" : "Включить анимацию"} onClick={() => setMotionEnabled(!motionEnabled)}>
              {motionEnabled ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
            </button>}
          </div>
        </div>
      </div>
      {"painted" in selected && <ArtControls />}
      <div className="frame-room__filters">
        <select aria-label="Категория рамок" value={collection} onChange={(e) => setCollection(e.target.value as CollectionFilter)}>
          {FRAME_COLLECTIONS.map(({id,name}) => <option key={id} value={id}>{id === "all" ? "Все категории" : name}</option>)}
        </select>
        <select aria-label="Доступность рамок" value={access} onChange={(e) => setAccess(e.target.value)}>
          <option value="all">Все рамки</option><option value="open">Доступные</option><option value="locked">Закрытые</option>
        </select>
        <label><SearchIcon size={16} /><input type="search" placeholder="Поиск" aria-label="Поиск рамки" value={search} onChange={e => setSearch(e.target.value)} /></label>
      </div>
      <div className="frame-room__grid" key={collection + ":" + access + ":" + search} aria-label="Примерить рамку">
        {visibleFrames.map(({ frame, unlocked }) => (
          <button key={frame.id} type="button" aria-pressed={selected.id === frame.id} disabled={update.isPending}
            onClick={() => setPreviewId(frame.id)} title={frame.name} aria-label={`Примерить ${frame.name}${unlocked ? "" : ", закрыта"}`}>
            <img className="frame-mini-motion" src={frame.asset.replace(".webp", "-thumb.webp")} alt="" loading="lazy" decoding="async" />
            {profile.avatarFrame === frame.id ? <CheckIcon className="is-worn" /> : !unlocked && <LockKeyholeIcon />}
            <span>{frame.name}</span>
          </button>
        ))}
        {!visibleFrames.length && <div className="col-span-full py-4 text-center text-sm">Рамок не найдено
          <button type="button" className="ml-2 text-primary" onClick={resetFilters}>Сбросить фильтры</button></div>}
      </div>
    </section>
  );
}

function ProfileFace({ profile, size }: { profile: PublicProfile; size: number }) {
  return (
    <Avatar style={{ width: size, height: size }}>
      {profile.avatarUrl && (
        <AvatarImage src={imageSrc(profile.avatarUrl, 360)} alt="" />
      )}
      <AvatarFallback className={size >= 100 ? "font-display text-3xl" : undefined}>
        {(profile.displayName || "?").charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(preference.matches);
    preference.addEventListener("change", change);
    return () => preference.removeEventListener("change", change);
  }, []);
  return reduced;
}
