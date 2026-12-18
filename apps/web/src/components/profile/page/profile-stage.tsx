import type { EarnedAchievement, FollowKind, PublicProfile, Rank } from "@animeshadow/shared";
import { ActivityIcon, Clock3Icon, ClapperboardIcon, BookOpenIcon, StarIcon, CircleCheckIcon, PanelsTopLeftIcon, UsersIcon, TrophyIcon, LayersIcon, GiftIcon, ChevronDownIcon, GitCompareArrowsIcon, Loader2Icon, MessageSquarePlusIcon, PencilIcon, Settings2Icon, ShuffleIcon } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AchievementDetailDialog } from "@/components/achievement-detail-dialog";
import { LogoWatermark } from "@/components/brand/logo-watermark";
import { ProMark } from "@/components/common/pro-mark";
import { AchievementTip, HoloAchievementBadge } from "@/components/holo-achievement-badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useScrollDirection } from "@/hooks/use-scroll-direction";
import { useT } from "@/i18n";
import { imageSrc } from "@/lib/format";
import { cn } from "@/lib/utils";
import { shadowFrame } from "@/lib/avatar-frames";
import { PresenceDot } from "../identity-extras";
import { AvatarFrameRing, ProfileTitleBadge } from "../profile-cosmetics";
import { ProfileLights } from "@/components/layout/holiday-charms";
import { AvatarFrameGallery } from "../avatar-frame-gallery";
import { levelOf } from "../profile-level";
import { BannerEditButtons } from "../profile-media-editor";
import { ProfileBanner } from "../profile-banner";
import { LevelExperience, LevelLabel } from "../level-visuals";
import { ShareProfileButton } from "../share-profile";
import type { ProfileMedia } from "../use-profile-media";
import { plural } from "./format";
import { ReportProfileButton } from "./report-profile";
import { FollowButton, SocialLine } from "./social";

const RANK_RING: Record<Rank, string> = {
  NOVICE: "ring-muted-foreground/40",
  ADVANCED: "ring-emerald-500/70",
  EXPERT: "ring-sky-500/70",
  LEGEND: "ring-amber-400/80",
};

const PRESENCE_TEXT: Record<PublicProfile["onlineStatus"], string | null> = {
  ONLINE: "в сети",
  DND: "не беспокоить",
  OFFLINE: null,
};

/**
 * The top of the profile: the cover runs the page's full width and fades
 * into it. Over its lower edge sit the avatar and the profile details:
 * name, nickname, level, presence, bio, and the
 * achievements pinned to the showcase. On the right — or under it all on a
 * phone — share, and "customise" on one's own profile or "compare tastes"
 * on someone else's. The cover and the avatar are edited where they are.
 */
export function ProfileStage({
  profile,
  own,
  media,
  onCustomise,
  onCompare,
  onNeedUsername,
  onPeople,
  onWrite,
}: {
  profile: PublicProfile;
  own: boolean;
  media: ProfileMedia;
  onCustomise?: () => void;
  onCompare?: () => void;
  onNeedUsername?: () => void;
  /** Opens the followers / following / friends list. */
  onPeople: (kind: FollowKind) => void;
  /** Takes one to the wall, cursor in the field. */
  onWrite?: () => void;
}) {
  const t = useT();
  const level = useMemo(() => levelOf(profile), [profile]);
  const showProgress = own || (!profile.hidden.profile && !profile.hidden.stats);
  const [opened, setOpened] = useState<EarnedAchievement | null>(null);
  const initial = (profile.displayName || "?").charAt(0).toUpperCase();
  const since = new Date(profile.memberSince).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
  const presence = PRESENCE_TEXT[profile.onlineStatus];
  const framed = Boolean(shadowFrame(profile.avatarFrame));
  const pinned = profile.showcaseAchievementIds
    .map((id) => profile.achievements.find((a) => a.id === id && a.earned))
    .filter((a): a is EarnedAchievement => a != null);

  // The picture itself — on one's own profile a button that changes it,
  // with the shade and pencil on the picture only, below the frame and presence dot.
  const face = (
    <div className="relative grid size-[76px] place-items-center overflow-hidden rounded-full bg-card font-display text-4xl sm:size-[106px] lg:size-[120px]">
      {profile.avatarUrl ? <img src={imageSrc(profile.avatarUrl)} alt="" className="size-full object-cover" /> : initial}
      {own && (
        <span className="pointer-events-none absolute inset-0 hidden place-items-center bg-black/45 text-white opacity-0 transition-opacity duration-200 group-hover/face:opacity-100 sm:grid">
          {media.avatarBusy ? <Loader2Icon className="size-6 animate-spin" /> : <PencilIcon className="size-6" />}
        </span>
      )}
    </div>
  );
  const avatar = (
    <div className="relative shrink-0">
      <AvatarFrameRing frame={profile.avatarFrame} weeklyPlace={profile.weeklyWatchAward?.place} monthlyPlace={profile.monthlyWatchAward?.place} fallback={RANK_RING[profile.rank]}>
        {own ? (
          <button
            type="button"
            onClick={media.pickAvatar}
            disabled={media.avatarBusy}
            aria-label="Сменить аватар"
            className="group/face block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {face}
          </button>
        ) : (
          face
        )}
      </AvatarFrameRing>
      <PresenceDot status={profile.onlineStatus} className={cn("z-30", framed ? "right-[15%] top-[15%]" : "right-2 top-2 sm:right-3 sm:top-3")} />
      {own && (
        <>
          <button
            type="button"
            onClick={media.randomAvatar}
            disabled={media.avatarBusy}
            aria-label="Случайный аватар"
            title="Случайный аватар"
            className={cn("absolute z-30 grid size-8 place-items-center rounded-full border-2 border-background bg-card text-primary shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground disabled:pointer-events-none disabled:opacity-60", framed ? "bottom-[9%] right-[6%]" : "-bottom-0.5 -right-0.5")}
          >
            {media.avatarBusy ? <Loader2Icon className="size-3.5 animate-spin" /> : <ShuffleIcon className="size-3.5" />}
          </button>
        </>
      )}
    </div>
  );

  return (
    <section className="viewer-card">
      {/* The cover, edge to edge, fading into the page. */}
      <div className="viewer-cover relative overflow-hidden">
        <ProfileBanner url={profile.bannerUrl} accent={profile.accentColor} className="absolute inset-0 h-full" />
        <div aria-hidden className="cover-edge-fade absolute inset-0 bg-gradient-to-t from-background via-background/35 to-background/10" />
        <ProfileLights decor={profile.layout.decor} />
        {!profile.bannerUrl && <LogoWatermark className="-right-10 top-1/2 size-80 -translate-y-1/2 rotate-6 text-foreground/[0.05]" />}
        {own && (
          <div className="absolute inset-x-0 top-3 z-[2] mx-auto flex max-w-[1400px] justify-end px-4 sm:top-4 sm:px-6">
            <BannerEditButtons media={media} />
          </div>
        )}
      </div>

      <div className="viewer-head">
        <div className="viewer-identity">
        <div className="viewer-face">
          {avatar}
        </div>

        <div className="viewer-name">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="min-w-0 font-display text-[1.8rem] leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl">
              {profile.displayName}
            </h1>
            {profile.isPro && <ProMark />}
            <ProfileTitleBadge title={profile.profileTitle} />
          </div>
          <div className="viewer-meta text-sm text-muted-foreground">
            {profile.username && <span className="break-all">@{profile.username}</span>}
            <LevelLabel level={level.level} selected={profile.levelEffect} animated />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {presence && (
              <span className={cn("inline-flex items-center gap-1.5", profile.onlineStatus === "ONLINE" ? "text-emerald-400" : "text-amber-400")}>
                <span className="size-1.5 rounded-full bg-current" />
                {presence}
              </span>
            )}
            <span className="text-muted-foreground/70">На сайте с {since}</span>
          </div>
          {showProgress && (
            <div className="mt-1 flex flex-col gap-1.5">
              <LevelExperience info={level} />
            </div>
          )}
          {profile.bio && <Bio text={profile.bio} />}
          {pinned.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {pinned.map((a) => (
                <Tooltip key={a.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setOpened(a)}
                      className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent-line-soft)] bg-card/60 py-0.5 pl-0.5 pr-2.5 text-[11px] transition-[border-color,transform] hover:-translate-y-0.5 hover:border-primary/40 sm:pr-3 sm:text-xs"
                    >
                      <span className="achx-tilt">
                        <HoloAchievementBadge id={a.id} rarity={a.rarity} earned earnedAt={a.earnedAt} variant="circle" tip={false} className="size-6 sm:size-7" />
                      </span>
                      <span className="max-w-28 truncate sm:max-w-36">{t(`achievements.items.${a.id}.title` as "achievements.items.critic.title")}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-64 p-0">
                    <AchievementTip id={a.id} rarity={a.rarity} earned earnedAt={a.earnedAt} />
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          )}
        </div>

        </div>

        <div className="viewer-actions">
        <div className="viewer-buttons">
          <ShareProfileButton
            profile={profile}
            own={own}
            onNeedUsername={onNeedUsername}
            className="order-3 h-11 min-w-0 flex-1 justify-center gap-1.5 rounded-xl px-2 sm:order-none sm:gap-2 sm:px-4 lg:flex-none max-sm:h-10 max-sm:text-xs"
          />
          {own ? (
            <button
              type="button"
              onClick={onCustomise}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/20 lg:flex-none"
            >
              <Settings2Icon className="size-4" />
              Настройки
            </button>
          ) : (
            <>
              <FollowButton userId={profile.id} className="order-1 grow basis-[calc(100%-3.25rem)] sm:order-none sm:basis-auto sm:flex-1 lg:flex-none" />
              {onWrite && (
                <button
                  type="button"
                  onClick={onWrite}
                  title="Написать на стене"
                  className="order-3 inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-card/90 px-3 text-sm font-medium text-foreground transition-colors hover:border-white/30 hover:bg-black/50 sm:order-none sm:gap-2 sm:px-4 lg:flex-none max-sm:h-10 max-sm:text-xs"
                >
                  <MessageSquarePlusIcon className="size-4 shrink-0" />
                  <span className="truncate">Написать</span>
                </button>
              )}
              {onCompare && (
                <button
                  type="button"
                  onClick={onCompare}
                  title="Сравнить вкусы"
                  className="order-3 inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-black/35 px-2 text-sm font-medium text-foreground backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-black/50 sm:order-none sm:gap-2 sm:px-4 lg:flex-none max-sm:h-10 max-sm:text-xs"
                >
                  <GitCompareArrowsIcon className="size-4 shrink-0" />
                  <span className="truncate">Сравнить</span>
                </button>
              )}
              <ReportProfileButton userId={profile.id} name={profile.displayName} className="order-2 sm:order-none" />
            </>
          )}
        </div>
        {/* Friends, followers, following — under the buttons, on the right. */}
        <div className="viewer-connections">
          <AvatarFrameGallery profile={profile} own={own} />
          <SocialLine userId={profile.id} onOpen={onPeople} className="viewer-social max-w-full" views={profile.views} />
        </div>
        </div>
      </div>
      <AchievementDetailDialog achievement={opened} onOpenChange={(open) => !open && setOpened(null)} />
    </section>
  );
}

/**
 * The description: two lines, and the rest opens smoothly — the height
 * runs from two lines to the whole text and back, the last line fading
 * while it's closed.
 */
function Bio({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState({ full: 0, line: 22 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ full: el.scrollHeight, line: parseFloat(getComputedStyle(el).lineHeight) || 22 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);
  const closed = Math.round(size.line * 2);
  const long = size.full > closed + 1;
  const fade = long && !open ? "linear-gradient(to bottom, #000 45%, transparent)" : undefined;
  return (
    <div className="max-w-2xl">
      <div
        className="overflow-hidden transition-[max-height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ maxHeight: long ? (open ? size.full : closed) : undefined, maskImage: fade, WebkitMaskImage: fade }}
      >
        <p ref={ref} className="whitespace-pre-line text-sm leading-relaxed text-foreground/85 [overflow-wrap:anywhere]">
          {text}
        </p>
      </div>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
        >
          {open ? "Свернуть" : "Читать полностью"}
          <ChevronDownIcon className={cn("size-3.5 transition-transform duration-300", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

export function ProfileStatsStrip({ profile }: { profile: PublicProfile }) {
  if (profile.hidden.stats) return null;
  const s = profile.stats;
  const hours = Math.floor(s.hoursWatched);
  const minutes = Math.round(s.hoursWatched * 60);
  const cells = [
    { icon: ClapperboardIcon, label: plural(s.episodesWatched, "серия", "серии", "серий"), value: s.episodesWatched.toLocaleString("ru-RU") },
    {
      icon: Clock3Icon, label: hours > 0 ? plural(hours, "час", "часа", "часов") : plural(minutes, "минута", "минуты", "минут"),
      value: (hours > 0 ? hours : minutes).toLocaleString("ru-RU"),
    },
    { icon: CircleCheckIcon, label: "Досмотрено", value: s.titlesCompleted.toLocaleString("ru-RU") },
    { icon: StarIcon, label: "Ср. оценка", value: s.meanScore != null ? s.meanScore.toFixed(1) : "—" },
  ];
  return (
    <dl className="viewer-stats">
      {cells.map(({ icon: Icon, label, value }) => (
        <div key={label}>
          <dt><Icon aria-hidden />{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface TabDef<T extends string> {
  id: T;
  label: string;
  count?: string | number;
}

/**
 * The profile's tabs: a row that sticks under the site header (taking its
 * place on a phone while it is tucked away).
 */
export function ProfileTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<TabDef<T>>;
  value: T;
  onChange: (id: T) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const { down, nearTop } = useScrollDirection();
  const icons: Record<string, typeof UsersIcon> = {
    overview: PanelsTopLeftIcon, people: UsersIcon, list: BookOpenIcon, trophies: TrophyIcon,
    activity: ActivityIcon, collections: LayersIcon, invite: GiftIcon,
  };
  useLayoutEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !active || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [value, tabs]);
  return (
    <nav aria-label="Разделы профиля" className="viewer-nav" data-tucked={down && !nearTop}>
      <div ref={rowRef} role="tablist" aria-label="Профиль"
        onKeyDown={(e) => {
          const index = tabs.findIndex((tab) => tab.id === value);
          const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1
            : ["ArrowRight", "ArrowDown"].includes(e.key) ? (index + 1) % tabs.length
            : ["ArrowLeft", "ArrowUp"].includes(e.key) ? (index + tabs.length - 1) % tabs.length : -1;
          if (!tabs[next]) return;
          e.preventDefault();
          onChange(tabs[next].id);
          rowRef.current?.querySelectorAll("button")[next]?.focus({ preventScroll: true });
        }}>
        {tabs.map((tab) => {
          const active = tab.id === value;
          const Icon = icons[tab.id] ?? PanelsTopLeftIcon;
          return (
            <button key={tab.id} type="button" role="tab" id={`viewer-tab-${tab.id}`}
              aria-selected={active} aria-controls="viewer-panel" tabIndex={active ? 0 : -1}
              onClick={() => onChange(tab.id)}>
              <Icon aria-hidden />{tab.label}
              {tab.count != null && tab.count !== "" && <small>{tab.count}</small>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
