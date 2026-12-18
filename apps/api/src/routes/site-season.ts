import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { siteSeasonSchema, type SiteSeason } from "@animeshadow/shared";
import type { FastifyPluginAsync } from "fastify";
import { parse } from "../lib/validation.js";

export function createSeasonRoutes(file = join(process.cwd(), "data", "site-season.json")): FastifyPluginAsync {
  return async (app) => {
    let saved: SiteSeason | undefined;
    try {
      saved = siteSeasonSchema.parse(JSON.parse(await readFile(file, "utf8"))).season;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        app.log.warn("Could not read the site's seasonal setting");
      }
    }

    app.get("/site-season", async (_, reply) => {
      reply.header("cache-control", "no-store");
      return { season: saved ?? "default" };
    });

    let pending = Promise.resolve();
    app.patch("/admin/site-season", { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
      const next = parse(siteSeasonSchema, request.body);
      const write = pending.then(async () => {
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
        await rename(file + ".tmp", file);
        saved = next.season;
      });
      pending = write.catch(() => undefined);
      await write;
      return next;
    });
  };
}
