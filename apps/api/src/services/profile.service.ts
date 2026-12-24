import { forgetSession } from "../lib/session-guard.js";
import { ANIME_WITH_GENRES_INCLUDE, Prisma, type PrismaClient, toSummaryDto } from "@animeshadow/db";
import { canSeePart, readPrivacy, visibleParts } from "../lib/privacy.js";
import { proActive } from "../lib/pro.js";
import { weeklyWatchAwards } from "../lib/weekly-watch-awards.js";
import { monthlyWatchAwards } from "../lib/monthly-watch-awards.js";
import { animeQualifiedEpisodes, frameWatchProgress } from "../lib/frame-watch-progress.js";
import { isProLevelEffect, eligibleLevelEffects, visibleLevelEffect, LEVEL_EFFECT_SELECTION_FROM } from "@animeshadow/shared";
import { boundedWatchSession, moscowDayStart, splitWatchDays } from "../lib/watch-session.js";
import type {
  GuestSessionInput,
  MyProfile,
  ProfileCounters,
  ProfileLayout,
  ProfilePrivacy,
  ProfileStats,
  ProgressDetail,
  PublicProfile,
  Rank,
  UpdateProfileInput,
} from "@animeshadow/shared";
import {
  AVATAR_FRAMES,
  avatarFrameSchema,
  DEFAULT_PROFILE_LAYOUT,
  MAX_SHOWCASE_ACHIEVEMENTS,
  PROFILE_BLOCKS,
  profileLayoutSchema,
  PROFILE_TITLES,
  cosmeticUnlocked,
  effectiveAvatarFrame,
  effectiveProfileTitle,
  earnedSources,
  levelOf,
} from "@animeshadow/shared";
import { computeIsAdult } from "../lib/content-guard.js";
import { watchSecondsTotal, watchSessionsTotal } from "../lib/metrics.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UpstreamUnavailableError,
} from "../lib/errors.js";
import { isProfane } from "../lib/profanity.js";
import { fetchReactionGif, randomReactionCategory } from "../lib/reaction-gif.js";
import { TtlCache } from "../lib/cache.js";
import { type ImageExt, UserImageStore, decodeImageDataUrl } from "../lib/user-images.js";
import type { AchievementService } from "./achievement.service.js";

export interface ProfileServiceDeps {
  prisma: PrismaClient;
  achievements: AchievementService;
  /** Root of the uploads directory; avatars/ and banners/ live under it. */
  uploadsRoot: string;
  proForAll?: boolean;
}

const EPISODE_SECONDS = 1440;
// "Continue watching" on the profile — most-recently-touched titles only,
// not an ever-growing list of every title ever started.
const PROGRESS_ANIME_LIMIT = 10;

function rankOf(hours: number): Rank {
  if (hours >= 500) return "LEGEND";
  if (hours >= 100) return "EXPERT";
  if (hours >= 10) return "ADVANCED";
  return "NOVICE";
}

const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
/** Reaction gifs run large; anything past this is not worth keeping per user. */
const RANDOM_AVATAR_MAX_BYTES = 8 * 1024 * 1024;
const BANNER_MAX_BYTES = 6 * 1024 * 1024;

export class ProfileService {
  private readonly prisma: PrismaClient;
  private readonly achievements: AchievementService;
  private readonly images: UserImageStore;
  private readonly proForAll: boolean;
  // Recomputing "everyone's total comment likes, ranked" is one groupBy over
  // the whole Comment table — cheap at this site's scale, but there's no
  // reason to pay it again for every profile view in the same few minutes.
  // Single entry (the key is constant), so this is really just a TTL box
  // around one value.
  private readonly commenterLeaderboard = new TtlCache<
    Array<{ userId: string; total: number }>
  >(5 * 60_000, 1);

  constructor(deps: ProfileServiceDeps) {
    this.prisma = deps.prisma;
    this.achievements = deps.achievements;
    this.images = new UserImageStore(deps.uploadsRoot);
    this.proForAll = deps.proForAll ?? false;
  }

  async getByUsername(username: string, viewerId?: string): Promise<PublicProfile> {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user) throw new NotFoundError("Профиль не найден.");
    return this.build(user.id, viewerId ?? null);
  }

  /** By id rather than username — comment authors don't all have one set,
   * but every one of them should still be clickable through to a profile. */
  async getById(userId: string, viewerId?: string): Promise<PublicProfile> {
    const exists = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundError("Профиль не найден.");
    return this.build(userId, viewerId ?? null);
  }

  /**
   * Whether `viewerId` may see one part of `ownerId`'s profile. The owner
   * always may; "users" means any signed-in account.
   */
  async canSee(
    ownerId: string,
    viewerId: string | null,
    part: keyof ProfilePrivacy,
  ): Promise<boolean> {
    if (viewerId === ownerId) return true;
    const exists = await this.prisma.user.findUnique({ where: { id: ownerId }, select: { id: true } });
    if (!exists) throw new NotFoundError("Профиль не найден.");
    return canSeePart(this.prisma, ownerId, viewerId, part);
  }

  async getMine(userId: string): Promise<MyProfile> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const base = await this.build(userId, userId);
    const theme =
      user.theme === "light" || user.theme === "dark" || user.theme === "system"
        ? user.theme
        : null;
    return {
      ...base,
      selectedAvatarFrame: avatarFrameSchema.safeParse(user.avatarFrame).data ?? null,
      email: user.email,
      theme,
      birthDate: user.birthDate ? user.birthDate.toISOString().slice(0, 10) : null,
      isAdult: computeIsAdult(user.birthDate),
      privacy: readPrivacy(user.profilePrivacy),
    };
  }

  async update(userId: string, input: UpdateProfileInput): Promise<MyProfile> {
    if (input.showcaseAchievementIds !== undefined) {
      if (input.showcaseAchievementIds.length > MAX_SHOWCASE_ACHIEVEMENTS) {
        throw new BadRequestError(`Можно закрепить не больше ${MAX_SHOWCASE_ACHIEVEMENTS} ачивок.`);
      }
      const earned = await this.achievements.list(userId);
      const earnedIds = new Set(earned.filter((a) => a.earned).map((a) => a.id));
      const allOwned = input.showcaseAchievementIds.every((id) => earnedIds.has(id));
      if (!allOwned) throw new BadRequestError("Эта ачивка вам недоступна.");
    }

    // A frame or a title is only wearable once its achievement is earned.
    // Checked here rather than trusted from the client: the ids are public,
    // so the request is the one place this can actually be enforced.
    if (input.avatarFrame !== undefined || input.profileTitle !== undefined || input.levelEffect != null) {
      // The level comes from the same formula the page shows (levels.ts),
      // over the account's own profile.
      const own = await this.build(userId, userId);
      const has = {
        earnedIds: own.achievements.filter((a) => a.earned).map((a) => a.id),
        level: levelOf(own).level,
        pro: own.isPro,
        memberSince: own.memberSince,
        weeklyWatchPlace: own.weeklyWatchAward?.place,
        weeklyWatchPlaces: own.weeklyWatchPlaces,
        monthlyWatchPlace: own.monthlyWatchAward?.place,
        monthlyWatchPlaces: own.monthlyWatchAward?.places,
        animeQualifiedEpisodes: animeQualifiedEpisodes(own.frameWatchProgress),
      };
      if (input.levelEffect && (isProLevelEffect(input.levelEffect) ? !own.isPro : has.level < LEVEL_EFFECT_SELECTION_FROM || !eligibleLevelEffects(has.level).includes(input.levelEffect))) {
        throw new BadRequestError("Этот эффект ещё не открыт.");
      }
      if (
        input.avatarFrame != null &&
        !cosmeticUnlocked(AVATAR_FRAMES, input.avatarFrame, has)
      ) {
        throw new BadRequestError("Эта рамка ещё не открыта.");
      }
      if (
        input.profileTitle != null &&
        !cosmeticUnlocked(PROFILE_TITLES, input.profileTitle, has)
      ) {
        throw new BadRequestError("Эта приписка ещё не открыта.");
      }
    }

    if (input.titlePrefix !== undefined || input.titleIcon !== undefined) {
      const user = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { proSince: true, trialUntil: true, proUntil: true, titleUnlocked: true },
      });
      if (!proActive(user) && !user.titleUnlocked) {
        throw new BadRequestError("Свой значок и подпись доступны только с PRO.");
      }
      if (input.titlePrefix && isProfane(input.titlePrefix)) {
        throw new BadRequestError("Недопустимый текст в подписи.");
      }
    }

    // The bio is the one free-text field every account can write and every
    // visitor to that profile can read, so it gets the same filter as the
    // PRO-only signature above — that one was checked and this one wasn't,
    // which had it backwards: this is the field with the larger audience
    // and no subscription standing behind it.
    if (input.bio && isProfane(input.bio)) {
      throw new BadRequestError("Недопустимый текст в описании профиля.");
    }

    let birthDate: Date | undefined;
    if (input.birthDate !== undefined) {
      const existing = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { birthDate: true },
      });
      // Set once — a self-reported date is only meaningful as a one-time
      // confirmation, not a dial a lapsed adult could flip back and forth.
      if (existing.birthDate != null) {
        throw new BadRequestError("Дата рождения уже подтверждена.");
      }
      const parsed = new Date(`${input.birthDate}T00:00:00.000Z`);
      const now = Date.now();
      const minDate = new Date(now - 120 * 365.25 * 86_400_000);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() > now || parsed < minDate) {
        throw new BadRequestError("Некорректная дата рождения.");
      }
      birthDate = parsed;
    }

    // Only titles that exist, each once, in the order given.
    let favorites: number[] | undefined;
    if (input.favoriteAnimeIds !== undefined) {
      const wanted = [...new Set(input.favoriteAnimeIds)].slice(0, 5);
      const found = await this.prisma.anime.findMany({
        where: { id: { in: wanted } },
        select: { id: true },
      });
      const ok = new Set(found.map((a) => a.id));
      favorites = wanted.filter((id) => ok.has(id));
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.onlineStatus ? { onlineStatus: input.onlineStatus } : {}),
        ...(input.accentColor !== undefined
          ? { accentColor: input.accentColor }
          : {}),
        ...(input.theme !== undefined ? { theme: input.theme } : {}),
        ...(input.showcaseAchievementIds !== undefined
          ? { showcaseAchievementIds: input.showcaseAchievementIds }
          : {}),
        ...(input.titlePrefix !== undefined ? { titlePrefix: input.titlePrefix } : {}),
        ...(input.titleIcon !== undefined ? { titleIcon: input.titleIcon } : {}),
        ...(input.avatarFrame !== undefined ? { avatarFrame: input.avatarFrame } : {}),
        ...(input.levelEffect !== undefined ? { levelEffect: input.levelEffect } : {}),
        ...(input.profileTitle !== undefined ? { profileTitle: input.profileTitle } : {}),
        ...(birthDate !== undefined ? { birthDate } : {}),
        ...(input.layout !== undefined ? { profileLayout: normalizeLayout(input.layout) } : {}),
        ...(input.privacy !== undefined ? { profilePrivacy: input.privacy } : {}),
        ...(favorites !== undefined ? { favoriteAnimeIds: favorites } : {}),
      },
    });
    return this.getMine(userId);
  }

  async setUsername(userId: string, username: string): Promise<MyProfile> {
    const taken = await this.prisma.user.findUnique({ where: { username } });
    if (taken && taken.id !== userId) {
      throw new ConflictError("Этот ник уже занят.");
    }
    try {
      const saved = await this.prisma.user.updateMany({
        where: { id: userId, username: null }, data: { username },
      });
      if (!saved.count && taken?.id !== userId) throw new ConflictError("У аккаунта уже есть ник. Обновите страницу.");
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("Этот ник уже занят.");
      }
      throw error;
    }
    forgetSession(userId);
    return this.getMine(userId);
  }

  async setAvatar(userId: string, dataUrl: string): Promise<{ avatarUrl: string }> {
    const { bytes, ext } = decodeImageDataUrl(dataUrl, AVATAR_MAX_BYTES);
    return { avatarUrl: await this.replaceImage(userId, "avatarUrl", bytes, ext) };
  }

  /**
   * A fresh random reaction gif, from the same pool a new account's default
   * avatar comes from. Downloaded and kept here rather than linked, so the
   * avatar outlives whatever nekos.best later does with the file.
   */
  async setRandomAvatar(userId: string): Promise<{ avatarUrl: string }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const url = await fetchReactionGif(randomReactionCategory());
      if (!url) continue;
      const image = await this.images.download(url, RANDOM_AVATAR_MAX_BYTES);
      if (!image) continue;
      return { avatarUrl: await this.replaceImage(userId, "avatarUrl", image.bytes, image.ext) };
    }
    throw new UpstreamUnavailableError("Не получилось получить гифку, попробуйте ещё раз.");
  }

  /** The wide picture behind the profile header, already cropped by the browser. */
  async setBanner(userId: string, dataUrl: string): Promise<{ bannerUrl: string }> {
    const { bytes, ext } = decodeImageDataUrl(dataUrl, BANNER_MAX_BYTES);
    return { bannerUrl: await this.replaceImage(userId, "bannerUrl", bytes, ext) };
  }

  /**
   * A random background from the catalogue: the wide key visual of one of
   * the better-known titles, copied to our disk. Says which title it came
   * from, so the page can name it.
   */
  async setRandomBanner(
    userId: string,
  ): Promise<{ bannerUrl: string; anime: { id: number; slug: string; title: string } }> {
    const pool = await this.prisma.anime.findMany({
      where: { bannerImage: { not: null } },
      orderBy: { members: { sort: "desc", nulls: "last" } },
      take: 400,
      select: { id: true, slug: true, title: true, titleLocalized: true, bannerImage: true, rating: true },
    });
    // Never a background from something the account might not be allowed to open.
    const safe = pool.filter((a) => a.rating !== "Rx" && a.rating !== "R+");
    for (let attempt = 0; attempt < 3 && safe.length > 0; attempt++) {
      const pick = safe[Math.floor(Math.random() * safe.length)]!;
      const image = await this.images.download(pick.bannerImage!, BANNER_MAX_BYTES);
      if (!image) continue;
      const bannerUrl = await this.replaceImage(userId, "bannerUrl", image.bytes, image.ext);
      return {
        bannerUrl,
        anime: { id: pick.id, slug: pick.slug, title: pick.titleLocalized ?? pick.title },
      };
    }
    throw new UpstreamUnavailableError("Не получилось подобрать фон, попробуйте ещё раз.");
  }

  async removeBanner(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { bannerUrl: true },
    });
    await this.prisma.user.update({ where: { id: userId }, data: { bannerUrl: null } });
    await this.images.removeIfLocal(user.bannerUrl);
  }

  /** Write the new file, point the account at it, and only then drop the old one. */
  private async replaceImage(
    userId: string,
    field: "avatarUrl" | "bannerUrl",
    bytes: Buffer,
    ext: ImageExt,
  ): Promise<string> {
    const before = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { avatarUrl: true, bannerUrl: true },
    });
    const url = await this.images.save(field === "avatarUrl" ? "avatars" : "banners", userId, bytes, ext);
    await this.prisma.user.update({ where: { id: userId }, data: { [field]: url } });
    await this.images.removeIfLocal(before[field]);
    return url;
  }

  async progress(userId: string): Promise<ProgressDetail[]> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { proSince: true, trialUntil: true, proUntil: true },
    });
    const isPro = this.proForAll || proActive(user);
    // Free accounts track their 10 most recent titles — PRO tracks
    // everything. `rawTake` is rows (one per touched episode, not per
    // anime — see the unique constraint on WatchProgress), generous enough
    // that a PRO account with a long history still gets every title back.
    const animeLimit = isPro ? Number.POSITIVE_INFINITY : PROGRESS_ANIME_LIMIT;
    const rawTake = isPro ? 2000 : 200;

    const [rows, sessions, library] = await Promise.all([
      this.prisma.watchProgress.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        include: {
          anime: { select: { slug: true, title: true, titleLocalized: true, imageUrl: true, episodes: true } },
        },
        take: rawTake,
      }),
      this.prisma.watchSession.groupBy({
        by: ["animeId"],
        where: { userId },
        _sum: { seconds: true },
      }),
      this.prisma.libraryEntry.findMany({
        where: { userId },
        select: { animeId: true, status: true },
      }),
    ]);

    const sessionByAnime = new Map(
      sessions.map((s) => [s.animeId, s._sum.seconds ?? 0]),
    );
    const statusByAnime = new Map(library.map((l) => [l.animeId, l.status]));

    // One row per anime — its most recently touched episode — not one row
    // per (anime, episode) pair, and capped to the most recent titles.
    // `rows` is already ordered by updatedAt desc, so the first row seen
    // for a given anime is its latest.
    const seen = new Set<number>();
    const perAnime: typeof rows = [];
    for (const r of rows) {
      if (seen.has(r.animeId)) continue;
      seen.add(r.animeId);
      perAnime.push(r);
      if (perAnime.length >= animeLimit) break;
    }

    return perAnime.map((r) => ({
      animeId: r.animeId,
      slug: r.anime.slug,
      title: r.anime.titleLocalized ?? r.anime.title,
      imageUrl: r.anime.imageUrl,
      episode: r.episode,
      episodesTotal: r.anime.episodes,
      positionSeconds: r.positionSeconds,
      durationSeconds: r.durationSeconds,
      completed: r.completed,
      status: statusByAnime.get(r.animeId) ?? null,
      totalSecondsOnTitle:
        sessionByAnime.get(r.animeId) ??
        (r.completed ? EPISODE_SECONDS * r.episode : r.positionSeconds),
      lastWatchedAt: r.updatedAt.toISOString(),
    }));
  }

  async logSession(
    userId: string,
    input: { animeId: number; episode: number; seconds: number; startedAt: string },
  ): Promise<void> {
    if (input.seconds < 15) return;
    const counted = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      let previous = await tx.watchSession.findFirst({ where: { userId, endedAt: { not: null } }, orderBy: { startedAt: "desc" }, select: { id: true, startedAt: true, endedAt: true, animeId: true, episode: true } });
      const bounded = boundedWatchSession(input, previous?.endedAt ?? null);
      if (!bounded) return 0;
      for (const { start, end, seconds } of splitWatchDays(bounded.startedAt, bounded.endedAt)) {
        const rewardSeconds = seconds;
        const merge = previous?.endedAt && previous.animeId === input.animeId && previous.episode === input.episode &&
          start.getTime() - previous.endedAt.getTime() <= 5000 && moscowDayStart(previous.startedAt).getTime() === moscowDayStart(start).getTime();
        // The heartbeat updates the current session, instead of adding a row every minute.
        if (merge) await tx.watchSession.update({ where: { id: previous!.id }, data: { seconds: { increment: seconds }, rewardSeconds: { increment: rewardSeconds }, endedAt: end } });
        else await tx.watchSession.create({ data: { userId, animeId: input.animeId, episode: input.episode, seconds, rewardSeconds, startedAt: start, endedAt: end } });
        previous = null;
      }
      return bounded.seconds;
    });
    if (!counted) return;
    // Same numbers, mirrored into an in-memory counter — Prometheus scrapes
    // this later at no extra DB cost, so "total minutes watched right now"
    // is a Grafana panel instead of an aggregate query against Postgres.
    watchSecondsTotal.inc({ audience: "registered" }, counted);
    watchSessionsTotal.inc({ audience: "registered" });
  }

  /** Player time from a visitor who isn't signed in — counted, never tied
   *  to a person: the only key is the random browser id. */
  async logGuestSession(input: GuestSessionInput): Promise<void> {
    if (input.seconds < 15) return;
    const bounded = boundedWatchSession(input, null);
    if (!bounded) return;
    await this.prisma.guestWatchSession.createMany({
      data: splitWatchDays(bounded.startedAt, bounded.endedAt).map(({ start, seconds }) => ({
        visitorId: input.visitorId,
        animeId: input.animeId,
        episode: input.episode,
        seconds,
        startedAt: start,
      })),
    });
    watchSecondsTotal.inc({ audience: "guest" }, bounded.seconds);
    watchSessionsTotal.inc({ audience: "guest" });
  }

  /** Recently counted views, so a refresh or a second look never reaches the database. */
  private readonly recentViews = new Map<string, number>();

  /**
   * One look at a profile: counted once a day per viewer (an account, or a
   * guest's browser id), never for the owner. The check and the count are
   * one statement — the visit row is written only if the last one is a day
   * old, and only then does the counter go up; within a day the in-memory
   * map answers without touching the database.
   */
  async recordView(profileId: string, viewerId: string | null, visitorId: string | null): Promise<void> {
    if (viewerId === profileId) return;
    const key = viewerId ?? (visitorId ? `v:${visitorId}` : null);
    if (!key) return;
    const memo = `${profileId}|${key}`;
    const now = Date.now();
    const last = this.recentViews.get(memo);
    if (last && now - last < 86_400_000) return;
    if (this.recentViews.size > 50_000) this.recentViews.clear();
    this.recentViews.set(memo, now);
    await this.prisma.$executeRaw`
      WITH visit AS (
        INSERT INTO "ProfileVisit" ("profileId", "viewerKey", "lastAt")
        VALUES (${profileId}, ${key}, now())
        ON CONFLICT ("profileId", "viewerKey") DO UPDATE SET "lastAt" = now()
        WHERE "ProfileVisit"."lastAt" < now() - interval '24 hours'
        RETURNING 1
      )
      UPDATE "User" SET "profileViews" = "profileViews" + 1
      WHERE "id" = ${profileId} AND EXISTS (SELECT 1 FROM visit)`.catch(() => undefined);
  }

  /** Visit rows older than two days are only clutter: the counter keeps the total. */
  async sweepVisits(): Promise<number> {
    const { count } = await this.prisma.profileVisit.deleteMany({ where: { lastAt: { lt: new Date(Date.now() - 2 * 86_400_000) } } });
    return count;
  }

  // ---- internals ----

  /** Whether the two follow each other — "friends" in the privacy settings. */
  private async areFriends(a: string, b: string): Promise<boolean> {
    const n = await this.prisma.follow.count({
      where: { OR: [{ followerId: a, followingId: b }, { followerId: b, followingId: a }] },
    });
    return n === 2;
  }

  private async build(userId: string, viewerId: string | null): Promise<PublicProfile & Pick<MyProfile, "frameWatchProgress">> {
    const [user, stats, achievements, standing, counters, weeklyAwards, frameProgress, monthlyAwards] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.computeStats(userId),
      this.achievements.list(userId),
      this.getCommenterStanding(userId),
      this.counters(userId),
      weeklyWatchAwards(this.prisma, [userId]),
      frameWatchProgress(this.prisma, [userId]),
      monthlyWatchAwards(this.prisma, [userId]),
    ]);
    const weekly = weeklyAwards.get(userId);
    const cosmetics = {
      earnedIds: achievements.filter((achievement) => achievement.earned).map((achievement) => achievement.id),
      level: 1, // Legacy level frames keep their existing display behavior.
      pro: proActive(user),
      memberSince: user.createdAt.toISOString(),
      weeklyWatchPlace: weekly?.award?.place,
      weeklyWatchPlaces: weekly?.places,
      monthlyWatchPlace: monthlyAwards.get(userId)?.place,
      monthlyWatchPlaces: monthlyAwards.get(userId)?.places,
      animeQualifiedEpisodes: animeQualifiedEpisodes(frameProgress.get(userId)),
    };

    // Privacy is decided here, once, and every block downstream only has to
    // honour a boolean.
    const privacy = readPrivacy(user.profilePrivacy);
    const own = viewerId === userId;
    // Only asked when some part is for friends only.
    const friend =
      !own && viewerId && Object.values(privacy).includes("friends") ? await this.areFriends(userId, viewerId) : false;
    const visible = visibleParts(privacy, viewerId, own, friend);
    const hidden = {
      list: !visible.list,
      stats: !visible.stats,
      activity: !visible.activity,
      watching: !visible.watching,
      profile: !visible.profile,
      social: !visible.social,
      favorites: !visible.favorites,
      achievements: !visible.achievements,
      wall: !visible.wall,
      views: !visible.views,
    };

    const favoriteRows =
      user.favoriteAnimeIds.length > 0
        ? await this.prisma.anime.findMany({
            where: { id: { in: user.favoriteAnimeIds } },
            include: ANIME_WITH_GENRES_INCLUDE,
          })
        : [];
    const favorites = user.favoriteAnimeIds
      .map((id) => favoriteRows.find((row) => row.id === id))
      .filter((row): row is (typeof favoriteRows)[number] => row != null)
      .map(toSummaryDto);

    const profile: PublicProfile = {
      ...(own ? { frameWatchProgress: frameProgress.get(userId) ?? [] } : {}),
      id: user.id,
      layout: readLayout(user.profileLayout),
      favorites: hidden.favorites ? [] : favorites,
      hidden,
      views: hidden.views ? null : user.profileViews,
      username: user.username,
      displayName: user.displayName,
      bio: hidden.profile ? null : user.bio,
      avatarUrl: user.avatarUrl,
      bannerUrl: user.bannerUrl,
      accentColor: user.accentColor,
      onlineStatus: user.onlineStatus as PublicProfile["onlineStatus"],
      rank: rankOf(stats.hoursWatched),
      isPro: proActive(user),
      weeklyWatchAward: weekly?.award ?? null,
      weeklyWatchPlaces: weekly?.places ?? [],
      monthlyWatchAward: monthlyAwards.get(userId) ?? null,
      memberSince: user.createdAt.toISOString(),
      stats: hidden.stats ? EMPTY_STATS : stats,
      achievements: hidden.achievements ? [] : achievements,
      // Re-checked against currently-earned achievements on every read, not
      // just at save time — an achievement removed/renamed server-side can't
      // leave a stale pin on display. Order (first = leftmost) is preserved.
      showcaseAchievementIds: hidden.achievements
        ? []
        : user.showcaseAchievementIds.filter((id) => achievements.some((a) => a.id === id && a.earned)),
      // Use the owner's unfiltered achievements: privacy must not change
      // what they may wear. Keep the saved selection for a later PRO renewal.
      avatarFrame: effectiveAvatarFrame(user.avatarFrame, cosmetics),
      levelEffect: visibleLevelEffect(user.levelEffect, proActive(user)),
      profileTitle: effectiveProfileTitle(user.profileTitle, cosmetics),
      titlePrefix: proActive(user) || user.titleUnlocked ? user.titlePrefix : null,
      titleIcon:
        proActive(user) || user.titleUnlocked ? (user.titleIcon as PublicProfile["titleIcon"]) : null,
      totalCommentLikes: standing.totalLikes,
      bonusXp: user.bonusXp,
      counters: hidden.list ? { ...counters, rated: 0, listed: 0 } : counters,
      hiddenXp: 0,
      commenterRank: standing.rank,
      totalRankedCommenters: standing.totalRanked,
    };
    // What the hidden parts are worth goes along as one number, so the
    // level is the same for every viewer.
    if (hidden.stats || hidden.list || hidden.achievements || hidden.favorites || hidden.profile) {
      const xpOf = (p: PublicProfile) => earnedSources(p).reduce((sum, s) => sum + s.xp, 0);
      profile.hiddenXp = Math.max(0, xpOf({
        ...profile, stats, counters, achievements, favorites, bio: user.bio,
        showcaseAchievementIds: user.showcaseAchievementIds.filter((id) => achievements.some((entry) => entry.id === id && entry.earned)),
      }) - xpOf(profile));
    }
    return profile;
  }

  /** The numbers behind the endless tasks. */
  private async counters(userId: string): Promise<ProfileCounters> {
    const [rated, listed, comments, followers, friends] = await Promise.all([
      this.prisma.libraryEntry.count({ where: { userId, score: { not: null } } }),
      this.prisma.libraryEntry.count({ where: { userId } }),
      this.prisma.comment.count({ where: { userId, deletedAt: null } }),
      this.prisma.follow.count({ where: { followingId: userId } }),
      this.prisma.$queryRaw<Array<{ n: bigint }>>`
        SELECT count(*) AS n
        FROM "Follow" a
        JOIN "Follow" b ON b."followerId" = a."followingId" AND b."followingId" = a."followerId"
        WHERE a."followerId" = ${userId}
      `,
    ]);
    return { rated, listed, comments, followers, friends: Number(friends[0]?.n ?? 0) };
  }

  /** 1-based rank by total likes received across every (non-deleted)
   * comment, against everyone who's ever posted one. See the cache field
   * above for why this doesn't hit the DB on every call. */
  private async getCommenterStanding(
    userId: string,
  ): Promise<{ totalLikes: number; rank: number | null; totalRanked: number }> {
    const board = await this.commenterLeaderboard.wrap("all", async () => {
      const rows = await this.prisma.comment.groupBy({
        by: ["userId"],
        where: { deletedAt: null },
        _sum: { likeCount: true },
      });
      return rows
        .map((r) => ({ userId: r.userId, total: r._sum.likeCount ?? 0 }))
        .sort((a, b) => b.total - a.total);
    });

    const idx = board.findIndex((r) => r.userId === userId);
    return {
      totalLikes: idx >= 0 ? board[idx]!.total : 0,
      rank: idx >= 0 ? idx + 1 : null,
      totalRanked: board.length,
    };
  }

  private async computeStats(userId: string): Promise<ProfileStats> {
    const [completed, sessionAgg, sessions, scored, completedLib, topRatedRows] =
      await Promise.all([
        this.prisma.watchProgress.findMany({
          where: { userId, completed: true },
          select: { animeId: true, updatedAt: true },
        }),
        this.prisma.watchSession.aggregate({
          where: { userId },
          _sum: { seconds: true, rewardSeconds: true },
        }),
        this.prisma.watchSession.findMany({
          where: { userId, endedAt: { not: null } },
          select: { seconds: true, startedAt: true },
        }),
        // Mean of the viewer's own scores from their list (public reviews are gone).
        this.prisma.libraryEntry.findMany({
          where: { userId, score: { not: null } },
          select: { score: true },
        }),
        this.prisma.libraryEntry.count({
          where: { userId, status: "COMPLETED" },
        }),
        // Real personal ratings only — never a title just sitting on the
        // list unscored, however long it's been there.
        this.prisma.libraryEntry.findMany({
          where: { userId, score: { not: null } },
          orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
          take: 3,
          include: {
            anime: { select: { slug: true, title: true, titleLocalized: true, imageUrl: true } },
          },
        }),
      ]);

    const topRated: ProfileStats["topRated"] = topRatedRows.map((r) => ({
      animeId: r.animeId,
      slug: r.anime.slug,
      title: r.anime.titleLocalized ?? r.anime.title,
      imageUrl: r.anime.imageUrl,
      score: r.score!,
    }));

    const episodesWatched = completed.length;
    const sessionSeconds = sessionAgg._sum.seconds ?? 0;
    const hoursWatched =
      Math.round(
        ((sessionSeconds > 0
          ? sessionSeconds
          : episodesWatched * EPISODE_SECONDS) /
          3600) *
          10,
      ) / 10;

    const meanScore = scored.length
      ? Math.round(
          (scored.reduce((n, r) => n + (r.score ?? 0), 0) / scored.length) * 10,
        ) / 10
      : null;

    // most productive day (by session seconds, fallback by completed episodes)
    const dayScore = new Map<string, number>();
    for (const s of sessions) {
      const key = s.startedAt.toISOString().slice(0, 10);
      dayScore.set(key, (dayScore.get(key) ?? 0) + s.seconds);
    }
    if (dayScore.size === 0) {
      for (const c of completed) {
        const key = c.updatedAt.toISOString().slice(0, 10);
        dayScore.set(key, (dayScore.get(key) ?? 0) + 1);
      }
    }
    let mostProductiveDay: string | null = null;
    let best = -1;
    for (const [day, score] of dayScore) {
      if (score > best) {
        best = score;
        mostProductiveDay = day;
      }
    }

    // Two weeks of real watch history, one row per day including the empty
    // ones — a chart with gaps punched out of it reads as "no data here",
    // which is exactly wrong for "you didn't watch anything that day".
    const ACTIVITY_DAYS = 14;
    const minutesByDay = new Map<string, number>();
    for (const s of sessions) {
      const key = s.startedAt.toISOString().slice(0, 10);
      minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + s.seconds / 60);
    }
    const episodesByDay = new Map<string, number>();
    for (const c of completed) {
      const key = c.updatedAt.toISOString().slice(0, 10);
      episodesByDay.set(key, (episodesByDay.get(key) ?? 0) + 1);
    }
    const startOfToday = Date.now();
    const dailyActivity = Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
      const day = new Date(startOfToday - (ACTIVITY_DAYS - 1 - i) * 86_400_000)
        .toISOString()
        .slice(0, 10);
      return {
        day,
        minutes: Math.round(minutesByDay.get(day) ?? 0),
        episodes: episodesByDay.get(day) ?? 0,
      };
    });

    const endedSessions = sessions.filter((s) => s.seconds > 0);
    const avgSessionMinutes = endedSessions.length
      ? Math.round(
          (endedSessions.reduce((n, s) => n + s.seconds, 0) /
            endedSessions.length /
            60) *
            10,
        ) / 10
      : null;

    // top genres by completed episodes
    let topGenres: ProfileStats["topGenres"] = [];
    if (completed.length > 0) {
      const links = await this.prisma.genreOnAnime.findMany({
        where: { animeId: { in: completed.map((c) => c.animeId) } },
        select: { animeId: true, genre: { select: { name: true } } },
      });
      const perAnime = new Map<number, number>();
      for (const c of completed) {
        perAnime.set(c.animeId, (perAnime.get(c.animeId) ?? 0) + 1);
      }
      const perGenre = new Map<string, number>();
      for (const l of links) {
        perGenre.set(
          l.genre.name,
          (perGenre.get(l.genre.name) ?? 0) + (perAnime.get(l.animeId) ?? 0),
        );
      }
      topGenres = [...perGenre.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
    }

    return {
      episodesWatched,
      hoursWatched,
      levelWatchSeconds: sessionAgg._sum.rewardSeconds ?? 0,
      titlesCompleted: completedLib,
      meanScore,
      topGenres,
      mostProductiveDay,
      avgSessionMinutes,
      dailyActivity,
      topRated,
    };
  }
}

const EMPTY_STATS: ProfileStats = {
  episodesWatched: 0,
  hoursWatched: 0,
  titlesCompleted: 0,
  meanScore: null,
  topGenres: [],
  mostProductiveDay: null,
  avgSessionMinutes: null,
  dailyActivity: [],
  topRated: [],
};


export { readPrivacy };

/**
 * A stored layout, made whole: blocks added since it was saved join at the
 * end rather than silently never appearing for everyone who saved one.
 */
export function readLayout(raw: unknown): ProfileLayout {
  const parsed = profileLayoutSchema.safeParse(raw);
  return normalizeLayout(parsed.success ? parsed.data : DEFAULT_PROFILE_LAYOUT);
}

function normalizeLayout(layout: ProfileLayout): ProfileLayout {
  const order = [...new Set(layout.order)].filter((b) => PROFILE_BLOCKS.includes(b));
  for (const block of PROFILE_BLOCKS) if (!order.includes(block)) order.push(block);
  return {
    order,
    hidden: [...new Set(layout.hidden)].filter((b) => PROFILE_BLOCKS.includes(b)),
    ...(layout.decor ? { decor: layout.decor } : {}),
    autoAccent: layout.autoAccent ?? false,
    progressStyle: layout.progressStyle ?? "classic",
    progressMetric: layout.progressMetric ?? "rank",
  };
}
