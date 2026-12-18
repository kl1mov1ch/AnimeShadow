import { localeQuerySchema } from "@animeshadow/shared";
import type { FastifyPluginAsync } from "fastify";
import { resolveAllowAdult } from "../lib/content-guard.js";
import { parse } from "../lib/validation.js";

export const discoverRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/discover",
    { preHandler: fastify.optionalAuth },
    async (request) => {
      const { lang } = parse(localeQuerySchema, request.query);
      const allowAdult = await resolveAllowAdult(fastify.prisma, request.userId, request.headers["x-adult-dob"]);
      const home = await fastify.services.catalog.getDiscover(lang, allowAdult);
      const clips = fastify.services.heroClips.list();
      const spotlights = home.spotlights.map((item) => {
        if (!clips[item.id]) return item;
        return { ...item, screenshots: [`/api/hero-still/${item.id}`, ...item.screenshots] };
      });
      const now = Date.now();
      const released = (item: (typeof home.thisSeason)[number]) =>
        item.airing !== "UPCOMING" && (!item.airedFrom || Date.parse(item.airedFrom) <= now);
      return {
        ...home, spotlights, spotlight: spotlights[0] ?? null,
        topAiring: home.topAiring.filter(released),
        thisSeason: home.thisSeason.filter(released),
        allTimeTop: home.allTimeTop.filter(released),
        mostPopular: home.mostPopular.filter(released),
        trendingNow: home.trendingNow.filter(released),
        trendingMonth: home.trendingMonth.filter(released),
      };
    },
  );
};
