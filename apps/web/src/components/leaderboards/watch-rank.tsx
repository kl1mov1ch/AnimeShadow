import { type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { CrownIcon, FilmIcon, MedalIcon, ShieldIcon, StarIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProMark } from "@/components/common/pro-mark";
import { LevelBadge } from "@/components/profile/level-visuals";
import { AvatarFrameRing, ProfileTitleBadge } from "@/components/profile/profile-cosmetics";
import { UserTitleBadge } from "@/components/user-title-badge";
import { imageSrc } from "@/lib/format";
import { publicLevelInfo, publicProfileHref } from "@/lib/public-identity";
import { cn } from "@/lib/utils";
import "./watch-identity.css";

import {
  watchTimeLabel,
  type WatchRank,
} from "@/lib/watch-leaderboard";

const rankMetal = (rank: number) =>
  rank === 1 ? "gold" : rank === 2 ? "silver" : rank === 3 ? "bronze" : "plain";

export function RankSeal({ rank, className }: { rank: number; className?: string }) {
  const Icon =
    rank === 1 ? CrownIcon : rank <= 3 ? MedalIcon : rank <= 10 ? StarIcon : ShieldIcon;
  return (
    <span
      className={cn("hall-rank-seal", className)}
      data-metal={rankMetal(rank)}
      role="img"
      aria-label={`Место ${rank}`}
    >
      <Icon aria-hidden className="size-3.5" />
      <span>{rank}</span>
    </span>
  );
}

export function ViewerAvatar({
  row,
  className,
  size = 40,
}: {
  row: WatchRank;
  className?: string;
  size?: number;
}) {
  return (
    <AvatarFrameRing frame={row.avatarFrame ?? null} weeklyPlace={row.weeklyWatchPlace} monthlyPlace={row.monthlyWatchPlace} fallback="ring-border" cap={false}>
      <Avatar className={className} style={{ width: `var(--hall-avatar-size, ${size}px)`, height: `var(--hall-avatar-size, ${size}px)` }}>
        {row.avatarUrl && <AvatarImage src={imageSrc(row.avatarUrl, 240)} alt="" />}
        <AvatarFallback className="hall-avatar-fallback">
          {row.displayName.trim().slice(0, 2).toLocaleUpperCase("ru-RU") || "影"}
        </AvatarFallback>
      </Avatar>
    </AvatarFrameRing>
  );
}

export function PodiumCard({
  row,
  currentUserId,
  proDays,
}: {
  row: WatchRank;
  currentUserId?: string;
  proDays?: number;
}) {
  const { rank } = row;
  const level = publicLevelInfo(row.xp);
  return (
    <Link
      className="victor"
      data-place={rank}
      to={publicProfileHref(row.username, row.userId)}
      aria-label={`${rank}-е место, ${row.displayName}, ${watchTimeLabel(row.seconds)}`}
      title={`${row.displayName} · ${row.titles} аниме · ${watchTimeLabel(row.seconds)}`}
    >
      {rank === 1 && <span className="victor-crown" aria-hidden />}
      <span className="victor-portrait"><ViewerAvatar row={row} size={80} /></span>
      <span className="victor-name">{row.displayName}</span>
      <span className="victor-handle">{row.userId === currentUserId ? "Это ты" : row.username ? "@" + row.username : `${row.titles} аниме`}</span>
      {level && <span className="victor-tier">{level.tier.name} · ур. {level.level}</span>}
      <strong>{watchTimeLabel(row.seconds)}</strong>
      {proDays && <span className="victor-award"><CrownIcon aria-hidden size={12} /> +{proDays} дн. PRO</span>}
    </Link>
  );
}

export function WatchRankingRow({
  row,
  leaderSeconds,
  mine = false,
  index = 0,
}: {
  row: WatchRank;
  leaderSeconds: number;
  mine?: boolean;
  index?: number;
}) {
  const content = (
    <>
      <RankSeal rank={row.rank} />
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <ViewerAvatar row={row} className="size-9 sm:size-10" />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold">{row.displayName}</span>
            {row.isPro && <ProMark />}
            {mine && <span className="hall-you-tag">Ты</span>}
          </p>
          <PublicRankDetails row={row} />
        </div>
      </div>
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
        {row.titles.toLocaleString("ru-RU")}
      </span>
      <span className="min-w-0 text-right">
        <strong className="block text-xs font-semibold tabular-nums sm:text-sm">
          {watchTimeLabel(row.seconds)}
        </strong>
        <span
          aria-hidden
          title="Относительно времени лидера"
          className="hall-time-track"
        >
          <span
            style={{
              width: `${Math.min(100, (row.seconds / Math.max(1, leaderSeconds)) * 100)}%`,
            }}
          />
        </span>
      </span>
    </>
  );
  const classes = cn("hall-ranking-row", mine && "hall-ranking-row-mine");
  const style = { "--hall-delay": `${Math.min(index, 8) * 30}ms` } as CSSProperties;
  return (
    <li>
      <Link to={publicProfileHref(row.username, row.userId)} className={classes} style={style}>{content}</Link>
    </li>
  );
}

function PublicRankDetails({ row }: { row: WatchRank }) {
  const level = publicLevelInfo(row.xp);
  return (
    <div className="hall-public-details">
      <div className="hall-public-details__meta">
        {level && <><LevelBadge info={level} size={24} animated={false} /><span className="hidden sm:inline">{level.tier.name}</span></>}
        {row.episodes != null && <span className="inline-flex items-center gap-1"><FilmIcon className="size-3" />{row.episodes.toLocaleString("ru-RU")} сер.</span>}
        {row.username && <span className="hidden truncate md:inline">@{row.username}</span>}
      </div>
      {(row.profileTitle || row.titlePrefix) && <div className="hall-public-details__titles"><ProfileTitleBadge title={row.profileTitle ?? null} tip={false} /><UserTitleBadge prefix={row.titlePrefix} icon={row.titleIcon} /></div>}
    </div>
  );
}
