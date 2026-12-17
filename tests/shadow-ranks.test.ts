import assert from "node:assert/strict";
import { test } from "node:test";
import { boundedWatchSession, splitWatchDays } from "../apps/api/src/lib/watch-session.ts";
import { sessionAccount, forgetSession } from "../apps/api/src/lib/session-guard.ts";
import { registerInputSchema, usernameSchema } from "../packages/shared/src/auth.ts";
import { resolveLevelEffect, LEVEL_EFFECTS } from "../packages/shared/src/level-effects.ts";
import { levelOf, type LevelInput, levelForXp, xpForLevel, MAX_LEVEL, LEVEL_TIERS } from "../packages/shared/src/levels.ts";

test("midnight in Moscow splits a month without losing fractional seconds", () => {
  const end = new Date("2026-11-30T21:00:40.250Z");
  const parts = splitWatchDays(new Date(end.getTime() - 60000), end);
  assert.deepEqual(parts.map(p => p.seconds), [20, 40]);
  assert.equal(parts[1]?.start.toISOString(), "2026-11-30T21:00:00.000Z");
  assert.equal(parts[0]?.end.getTime(), parts[1]?.start.getTime());
  assert.equal(parts.reduce((sum, item) => sum + item.seconds, 0), 60);
});

test("one delayed heartbeat cannot inflate the all-time ranking", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  const input = { startedAt: "2026-11-30T10:00:00Z", seconds: 86400 };
  assert.equal(boundedWatchSession(input, null, now)?.seconds, 75);
});

test("levels are monotonic, the final rank is reachable and existing XP is kept", () => {
  const cost = (level: number) => xpForLevel(level + 1) - xpForLevel(level);
  assert.equal(MAX_LEVEL, 3000);
  assert.equal(cost(99), 13);
  assert.equal(cost(100), 14);
  assert.equal(cost(149), 16);
  assert.equal(cost(150), Math.round(16 * 1.03));
  assert.equal(cost(1200), Math.round(16 * 1.03 * 1.005 ** 1050));
  assert.ok(Number.isSafeInteger(xpForLevel(MAX_LEVEL)));
  assert.equal(levelForXp(10), 2);
  assert.equal(LEVEL_TIERS.at(-1)?.from, MAX_LEVEL);
  for (let level = 2; level <= MAX_LEVEL; level++) {
    assert.equal(levelForXp(xpForLevel(level) - 1), level - 1);
    assert.equal(levelForXp(xpForLevel(level)), level);
  }
});

test("signup requires a searchable handle normalized like profile settings", () => {
  const form = { email: "person@example.com", password: "example_long", displayName: "Сора", acceptTerms: true };
  assert.equal(registerInputSchema.safeParse(form).success, false);
  assert.equal(registerInputSchema.parse({ ...form, username: " @Sora_77 " }).username, "sora_77");
  for (const handle of ["", "@a", "тест", "two words", "a".repeat(21), "@@test"]) {
    assert.equal(usernameSchema.safeParse(handle).success, false);
  }
});

test("a missing handle cannot stay cached after selection, tokens still require the correct version", async () => {
  let username: string | null = null;
  const db = { user: { findUnique: async () => ({ username, tokenVersion: 3, isBanned: false }) } };
  const id = "test-rank-user";
  const get = (version: number) => sessionAccount(db as never, id, version);
  assert.equal((await get(3))?.hasUsername, false);
  username = "sora";
  assert.equal((await get(3))?.hasUsername, true);
  assert.equal(await get(2), null);
  forgetSession(id);
});

test("PostgreSQL: unique signup handle and independent public rankings", {
  skip: process.env.RUN_SHADOW_RANK_DB_TESTS !== "1",
}, async (t) => {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/shadow_rank_test");
  const { createPrismaClient } = await import("../packages/db/dist/index.js");
  const { leaderboardRoutes } = await import("../apps/api/src/routes/leaderboards.ts");
  const { AuthService } = await import("../apps/api/src/services/auth.service.ts");
  const { watchMonth } = await import("../apps/api/src/lib/watch-month.ts");
  const db = createPrismaClient();
  t.after(() => db.$disconnect());
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const rollback = new Error("rollback fixtures");
  await assert.rejects(db.$transaction(async (tx) => {
    const prisma = Object.assign(Object.create(tx), { $transaction: (fn: (value: typeof tx) => unknown) => fn(tx) });
    const auth = new AuthService({ prisma, email: {} as never, uploadsDir: "tmp" });
    const input = registerInputSchema.parse({ email: "luna@example.invalid", username: "@Luna_7", displayName: "Луна", password: "example_long", acceptTerms: true });
    const user = await auth.registerWithoutVerification(input);
    assert.equal(user.username, "luna_7");
    await assert.rejects(auth.registerWithoutVerification({ ...input, email: "another@example.invalid" }), /занят/);
    const rival = await tx.user.create({ data: { displayName: "Рэн", email: "rival@example.invalid", passwordHash: "fixture" } });
    const now = new Date();
    await tx.watchSession.createMany({ data: [
      { userId: user.id, animeId: 1, seconds: 120, startedAt: now },
      { userId: rival.id, animeId: 1, seconds: 180, startedAt: now },
      { userId: user.id, animeId: 2, seconds: 300, startedAt: new Date(watchMonth(now).start.getTime() - 600000) },
    ] });
    let read!: (period: string) => Promise<{ me: { seconds: number; rank: number }; top: { userId: string }[] }>;
    await leaderboardRoutes({ prisma: tx, get(_url: string, _opts: unknown, handler: Function) {
      read = (period) => handler({ userId: user.id, query: { period } }, { header() {} });
    } } as never, {});
    const month = await read("month");
    const all = await read("all");
    assert.equal(month.me.seconds, 120);
    assert.equal(month.me.rank, 2);
    assert.equal(all.me.seconds, 420);
    assert.equal(all.me.rank, 1);
    assert.equal(all.top[0]?.userId, user.id);
    throw rollback;
  }, { timeout: 20000 }), (error) => error === rollback);
});

test("each full credited minute pays 10 XP, independently of episode marks", () => {
  const xp = (seconds: number, episodesWatched = 0) => levelOf({
    stats: { episodesWatched, titlesCompleted: 0, levelWatchSeconds: seconds },
    counters: { rated: 0, listed: 0, comments: 0, followers: 0, friends: 0 },
    achievements: [], totalCommentLikes: 0, favorites: [], showcaseAchievementIds: [],
    avatarUrl: null, bannerUrl: null, bio: null, bonusXp: 0, hiddenXp: 0,
  } as LevelInput).xp;
  assert.equal(xp(59), 0);
  assert.equal(xp(60), 10);
  assert.equal(xp(3600), 600);
  assert.equal(xp(3600, 1), 610);
});

test("level frames unlock every 300 levels, selection starts at 300", () => {
  LEVEL_EFFECTS.forEach((effect, index) => {
    assert.equal(resolveLevelEffect(Math.max(1, index * 300)), effect);
    if (index) assert.equal(resolveLevelEffect(index * 300 - 1), LEVEL_EFFECTS[index - 1]);
  });
  assert.equal(resolveLevelEffect(299, "fire"), "steel");
  assert.equal(resolveLevelEffect(300, "steel"), "steel");
  assert.equal(resolveLevelEffect(300, "frost"), "fire");
  assert.equal(resolveLevelEffect(1199, "fire"), "fire");
  assert.equal(resolveLevelEffect(1200, "fire"), "fire");
  assert.equal(resolveLevelEffect(1200, "phoenix"), "lightning");
});
