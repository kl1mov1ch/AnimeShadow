import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { createSeasonRoutes } from "../apps/api/src/routes/site-season.ts";

const fastify = createRequire(new URL("../apps/api/package.json", import.meta.url))("fastify");

test("season setting is guarded, validated and survives restart", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "as-season-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const start = () => {
    const server = fastify();
    server.decorate("authenticate", async (req, rep) => {
      if (!req.headers.role) return rep.code(401).send();
    });
    server.decorate("requireAdmin", async (req, rep) => {
      if (req.headers.role !== "admin") return rep.code(403).send();
    });
    server.register(createSeasonRoutes(join(dir, "season.json")));
    return server;
  };
  let app = start();
  const read = async () => (await app.inject({ url: "/site-season" })).json().season;
  const set = async (season: string, role = "admin") => (await app.inject({
    method: "PATCH", url: "/admin/site-season", headers: { role }, payload: { season },
  })).statusCode;
  assert.equal(await read(), "default");
  assert.equal(await set("winter", ""), 401);
  assert.equal(await set("winter", "user"), 403);
  assert.equal(await read(), "default");
  assert.equal(await set("winter"), 200);
  await app.close();
  app = start();
  assert.equal(await read(), "winter");
  assert.ok(await set("oops") >= 400);
  assert.equal(await read(), "winter");
  assert.equal(await set("halloween"), 200);
  assert.equal(await read(), "halloween");
  assert.equal(await set("default"), 200);
  assert.equal(await read(), "default");
  await app.close();
});
