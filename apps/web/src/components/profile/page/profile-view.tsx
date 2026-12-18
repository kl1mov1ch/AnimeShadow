import type { PublicProfile } from "@animeshadow/shared";
import { LockIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { FollowKind } from "@animeshadow/shared";
import { useSocial, useUserCollections, useUserList } from "@/lib/query";
import { useProfileAccentStyle } from "../profile-accent";
import { jumpTo } from "../profile-level";
import type { ProfileTaskActions } from "../profile-progression";
import type { StudioTab } from "../profile-studio";
import { useProfileMedia } from "../use-profile-media";
import { STATUS_ORDER, type ListStatus } from "./format";
import "./profile-layout.css";
import { ProfileStage, ProfileStatsStrip, ProfileTabs, type TabDef } from "./profile-stage";
import { ActivityTab } from "./tab-activity";
import { CollectionsTab } from "./tab-collections";
import { InviteTab } from "./tab-invite";
import { ListTab } from "./tab-list";
import { OverviewTab } from "./tab-overview";
import { PeopleTab } from "./social";
import { TrophiesTab } from "./tab-trophies";

type Tab = "overview" | "people" | "list" | "trophies" | "activity" | "collections" | "invite";
const TABS: Tab[] = ["overview", "people", "list", "trophies", "activity", "collections", "invite"];
const KINDS: FollowKind[] = ["friends", "followers", "following"];

/**
 * A profile, from the top: the stage (cover, avatar with its level, name,
 * bio, pinned achievements, actions), the player strip (level and the
 * headline numbers), then tabs — overview, list, trophies, activity,
 * collections. The open tab is in the address (?tab=, and ?status= for the
 * list), so a link opens the profile where it was, and only the open tab is
 * built and loaded.
 */
export function ProfileView({
  profile,
  own,
  onCustomise,
}: {
  profile: PublicProfile;
  own: boolean;
  onCustomise?: (tab?: StudioTab) => void;
}) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const style = useProfileAccentStyle(profile);
  // Unconditional, as hooks must be: on someone else's profile it simply
  // never gets a button wired to it.
  const media = useProfileMedia(profile);
  const tab: Tab = TABS.find((t) => t === params.get("tab")) ?? "overview";
  const rawStatus = params.get("status");
  const status: ListStatus | "ALL" = STATUS_ORDER.find((s) => s === rawStatus) ?? "ALL";
  const kind: FollowKind = KINDS.find((k) => k === params.get("people")) ?? "friends";
  const { data: social } = useSocial(profile.id);

  // For the counts on the tabs; both are small and shared with the tabs.
  const { data: list } = useUserList(profile.id, !profile.hidden.list);
  const { data: collections } = useUserCollections(profile.id);

  // When a shorter tab replaces a longer one, the page would shrink under the
  // reader and the browser would yank the view up. The block keeps just the
  // height that holds the view where it is, and gives it back as they scroll up.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [floor, setFloor] = useState(0);
  const needed = () => {
    const el = bodyRef.current;
    if (!el) return 0;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const below = document.documentElement.scrollHeight - (top + el.offsetHeight);
    return Math.max(0, Math.ceil(window.scrollY + window.innerHeight - top - below));
  };
  const holdHeight = () => setFloor(needed());
  const holding = floor > 0;
  useEffect(() => {
    if (!holding) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const need = needed();
        setFloor((f) => (need < f ? need : f));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [holding]);

  const open = (next: Tab, nextStatus?: ListStatus | "ALL", nextKind?: FollowKind) => {
    const p = new URLSearchParams(params);
    if (next === "overview") p.delete("tab");
    else p.set("tab", next);
    if (next === "list" && nextStatus && nextStatus !== "ALL") p.set("status", nextStatus);
    else p.delete("status");
    if (next === "people" && nextKind) p.set("people", nextKind);
    else if (next !== "people") p.delete("people");
    // The page stays where it is: switching a tab or a filter is not a new page.
    holdHeight();
    setParams(p, { replace: true, preventScrollReset: true });
  };

  /** A block of the overview: switch to it first if another tab is open,
   *  then scroll — and put the cursor in a field, if one is named. */
  const reach = (id: string, focus?: string) => {
    const away = tab !== "overview";
    if (away) open("overview");
    window.setTimeout(() => {
      jumpTo(id);
      if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    }, away ? 150 : 0);
  };

  const earned = profile.achievements.filter((a) => a.earned).length;
  const tabs: Array<TabDef<Tab>> = useMemo(
    () => [
      { id: "overview", label: "Обзор" },
      { id: "people", label: "Друзья", count: social?.friends ?? "" },
      { id: "list", label: "Аниме", count: profile.hidden.list ? undefined : (list?.length ?? "") },
      { id: "trophies", label: "Трофеи", count: `${earned}/${profile.achievements.length}` },
      { id: "activity", label: "Активность" },
      { id: "collections", label: "Подборки", count: collections?.items.length ?? "" },
      // Only on one's own profile: inviting friends and its rewards.
      ...(own ? [{ id: "invite" as const, label: "Пригласить" }] : []),
    ],
    [profile.hidden.list, list?.length, earned, profile.achievements.length, collections?.items.length, social, own],
  );

  const actions: ProfileTaskActions | undefined = own
    ? {
        pickAvatar: media.pickAvatar,
        pickBanner: media.pickBanner,
        openStudio: (studioTab) => onCustomise?.(studioTab),
        jump: (id) => {
          if (id === "trophies") open("trophies");
          else if (id === "people") open("people", undefined, "friends");
          else jumpTo(id);
        },
        go: (to) => navigate(to),
      }
    : undefined;

  return (
    <div style={style} className="viewer-profile mx-auto flex w-full min-w-0 max-w-[1320px] flex-col gap-4">
      <ProfileStage
        profile={profile}
        own={own}
        media={media}
        onCustomise={() => onCustomise?.("profile")}
        onNeedUsername={() => onCustomise?.("profile")}
        onPeople={(k) => open("people", undefined, k)}
        onCompare={!own && !profile.hidden.list ? () => reach("compare") : undefined}
        onWrite={() => reach("wall", "wall-input")}
      />
      {!own && profile.hidden.profile ? (
        <section className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-[var(--accent-line-soft)] bg-[var(--accent-surface)] px-6 py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-foreground/[0.06] text-muted-foreground">
            <LockIcon className="size-6" />
          </span>
          <p className="font-display text-xl">Профиль скрыт</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {profile.displayName} решил(а) не показывать свой профиль. Подписаться всё равно можно — вдруг откроет.
          </p>
        </section>
      ) : (
        <>
      <ProfileStatsStrip profile={profile} />
      <div id="profile-tabs-anchor" className="viewer-sections scroll-mt-24">
      <ProfileTabs tabs={tabs} value={tab} onChange={(id) => {
        open(id);
        const anchor = document.getElementById("profile-tabs-anchor");
        if (anchor && anchor.getBoundingClientRect().top < 55) anchor.scrollIntoView({ block: "start" });
      }} />
      <div
        ref={bodyRef}
        key={tab}
        style={floor > 0 ? { minHeight: `max(50vh, ${floor}px)` } : undefined}
        role="tabpanel" aria-labelledby={`viewer-tab-${tab}`} id="viewer-panel"
        className="viewer-body min-h-[50vh] min-w-0 animate-in duration-300 fade-in-0 slide-in-from-bottom-1"
      >
        {tab === "overview" && <OverviewTab profile={profile} own={own} actions={actions} go={open} />}
        {tab === "people" && <PeopleTab profile={profile} own={own} kind={kind} onKind={(k) => open("people", undefined, k)} />}
        {tab === "list" && <ListTab profile={profile} status={status} onStatus={(s) => open("list", s)} />}
        {tab === "trophies" && <TrophiesTab profile={profile} own={own} />}
        {tab === "activity" && <ActivityTab profile={profile} />}
        {tab === "collections" && <CollectionsTab profile={profile} own={own} />}
        {tab === "invite" && own && <InviteTab />}
      </div>
      </div>
        </>
      )}
      {own && media.elements}
    </div>
  );
}
