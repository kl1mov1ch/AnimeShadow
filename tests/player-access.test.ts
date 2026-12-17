import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL = "postgresql://localhost/player_unit_test";
process.env.JWT_SECRET = "only-used-by-player-authorization-unit-tests";
const access = () => import("../apps/api/src/lib/player-access.ts");

test("guest only receives the Kodik iframe without stream details", async () => {
  const { guestWatch } = await access();
  const source = { id: "kodik:1", format: "iframe", embedUrl: "https://kodik.example/episode", hlsEpisodes: { 1: "private" } };
  const page = guestWatch({ sources: [{ ...source, format: "hls" }], fallbackSources: [source, { ...source, id: "other:1" }] } as never);
  assert.equal(page.sources.length, 1);
  assert.equal(page.sources[0]?.format, "iframe");
  assert.doesNotMatch(JSON.stringify(page), /private|other:1/);
  assert.equal(guestWatch({ sources: [], reason: "ok" } as never).available, false);
});

test("native player grant is distinct from a login, expires and rejects tampering", async () => {
  const { mediaGrant, requireMedia } = await access();
  let cookie = "";
  mediaGrant({ userId: "member", user: { tv: 7 } } as never, {
    header(_key: string, value: string) { cookie = value; },
  } as never);
  assert.match(cookie, /HttpOnly; SameSite=Strict/);
  const check = (value: string) => requireMedia({ headers: { cookie: value }, server: { prisma: { user: {
    findUnique: async () => ({ tokenVersion: 7, isBanned: false, username: "member" }),
  } } } } as never);
  await check(cookie.split(";")[0]!);
  await assert.rejects(check(""));
  await assert.rejects(check(cookie.replace("member", "other")));
  const original = Date.now;
  try {
    Date.now = () => original() + 9 * 3600_000;
    await assert.rejects(check(cookie));
  } finally { Date.now = original; }
});
