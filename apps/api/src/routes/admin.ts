import {
  ADMIN_MAIL_RETENTION_DAYS,
  adminProActionSchema,
  adminProQuerySchema,
  adminCommentQuerySchema,
  adminReportQuerySchema,
  adminResolveReportsInputSchema,
  adminSetPasswordInputSchema,
  adminUpdateUserInputSchema,
  adminUserQuerySchema,
  adminPartyActionSchema,
  partySettingsInputSchema,
} from "@animeshadow/shared";
import { SECRET_RULES } from "../lib/secret-achievements.js";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { listPro, setPro } from "../lib/admin-pro.js";
import { referralOverview } from "../lib/referral.js";
import { parse } from "../lib/validation.js";

const idParams = z.object({ id: z.string().min(1) });

/** Every route here requires a fresh, DB-checked ADMIN role — see
 * requireAdmin in plugins/auth.ts. */
export const adminRoutes: FastifyPluginAsync = async (fastify) => {
  const { admin, comments } = fastify.services;
  const guard = { preHandler: [fastify.authenticate, fastify.requireAdmin] };
  fastify.get("/admin/today", guard, async () => admin.today());

  fastify.get("/admin/mail", guard, async (_request, reply) => {
    reply.header("Cache-Control", "private, no-store");
    return fastify.prisma.mailEvent.findMany({
      where: { createdAt: { gte: new Date(Date.now() - ADMIN_MAIL_RETENTION_DAYS * 86_400_000) } },
      select: { id: true, recipient: true, kind: true, status: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    });
  });

  fastify.get("/admin/users", guard, async (request) => {
    const query = parse(adminUserQuerySchema, request.query);
    return admin.listUsers(query);
  });

  fastify.patch("/admin/users/:id", guard, async (request) => {
    const { id } = parse(idParams, request.params);
    const input = parse(adminUpdateUserInputSchema, request.body);
    return admin.updateUser(request.userId!, id, input);
  });

  // PRO accounts: the list with its counts, and one change at a time.
  fastify.get("/admin/pro", guard, async (request) => listPro(fastify.prisma, parse(adminProQuerySchema, request.query)));
  // Secret achievements: the rules (only ever sent here) and how many have each.
  fastify.get("/admin/achievements/secret", guard, async () => {
    const counts = await fastify.prisma.userAchievement.groupBy({
      by: ["achievementId"],
      where: { achievementId: { in: SECRET_RULES.map((r) => r.id) } },
      _count: { _all: true },
    });
    const by = new Map(counts.map((c) => [c.achievementId, c._count._all]));
    return { items: SECRET_RULES.map((r) => ({ ...r, earnedBy: by.get(r.id) ?? 0 })) };
  });

  // Invites: how many came by a friend's code, rewards taken, top inviters.
  fastify.get("/admin/referrals", guard, async () => referralOverview(fastify.prisma));
  fastify.post("/admin/pro/:id", guard, async (request) => {
    const { id } = parse(idParams, request.params);
    const input = parse(adminProActionSchema, request.body);
    const row = await setPro(fastify.prisma, id, input);
    request.log.info({ adminId: request.userId, userId: id, action: input.action }, "admin changed a user's PRO");
    return row;
  });

  fastify.get("/admin/users/:id", guard, async (request) => {
    const { id } = parse(idParams, request.params);
    return admin.userDetail(id);
  });

  fastify.post(
    "/admin/users/:id/password",
    // Tighter than the admin routes' default: this is the one that hands
    // over an account, so a leaked admin session should not get to brute
    // through many of them quickly.
    { ...guard, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request) => {
      const { id } = parse(idParams, request.params);
      const { password } = parse(adminSetPasswordInputSchema, request.body);
      return admin.setPassword(request.userId!, id, password);
    },
  );

  // Watching together: sessions of the last month, summed from the session logs.
  fastify.get("/admin/party-stats", guard, async (request) => {
    const days = Number((request.query as { days?: string }).days);
    return fastify.services.party.stats([7, 30, 90].includes(days) ? days : 30);
  });

  // Rooms open now, and what the admin can do in them.
  fastify.get("/admin/parties", guard, async () => ({ rooms: fastify.services.party.adminRooms(), now: Date.now() }));

  fastify.post("/admin/parties/:code/action", guard, async (request) => {
    const { code } = parse(z.object({ code: z.string().min(4).max(16) }), request.params);
    const action = parse(adminPartyActionSchema, request.body);
    request.log.info({ code, action: action.action, admin: request.userId }, "admin room action");
    return fastify.services.party.adminAction(code, action);
  });

  fastify.patch("/admin/parties/:code/settings", guard, async (request) => {
    const { code } = parse(z.object({ code: z.string().min(4).max(16) }), request.params);
    return fastify.services.party.adminSettings(code, parse(partySettingsInputSchema, request.body));
  });

  fastify.get("/admin/comments", guard, async (request) => {
    const query = parse(adminCommentQuerySchema, request.query);
    return admin.listComments(query);
  });

  fastify.get("/admin/reports", guard, async (request) => {
    const query = parse(adminReportQuerySchema, request.query);
    return admin.listReports(query);
  });

  // The decision closes every open complaint about the profile.
  fastify.post("/admin/reports/:id/resolve", guard, async (request) => {
    const { id } = parse(idParams, request.params);
    const input = parse(adminResolveReportsInputSchema, request.body);
    return admin.resolveReports(request.userId!, id, input);
  });

  fastify.post("/admin/comments/:id/dismiss-reports", guard, async (request) => {
    const { id } = parse(idParams, request.params);
    return comments.dismissReports(id);
  });

  fastify.delete("/admin/comments/:id", guard, async (request, reply) => {
    const { id } = parse(idParams, request.params);
    await comments.adminRemove(id);
    reply.code(204);
  });
};
