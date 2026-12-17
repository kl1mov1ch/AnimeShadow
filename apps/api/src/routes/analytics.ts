import type { FastifyPluginAsync } from "fastify";
import { parse } from "../lib/validation.js";
import { z } from "zod";
import { parseUserAgent } from "../lib/user-agent.js";

const titleView = z.object({ id: z.number().int().positive().max(2147483647) });

export const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  const { analytics } = fastify.services;

  fastify.post("/analytics/title", { preHandler: fastify.optionalAuth }, async (request, reply) => {
    const { id } = parse(titleView, request.body);
    if (parseUserAgent(request.headers["user-agent"]).device !== "bot") {
      analytics.countTitle(id, request.userId);
    }
    reply.code(204);
  });

  // Older open tabs may still send these beacons during a rollout.
  fastify.post("/analytics/pageview", async (_request, reply) => { reply.code(204); });
  fastify.post("/analytics/leave", async (_request, reply) => { reply.code(204); });
};
