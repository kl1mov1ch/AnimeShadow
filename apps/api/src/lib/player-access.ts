import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { WatchResponse, WatchSource } from "@animeshadow/shared";
import { env, isProduction } from "../config/env.js";
import { UnauthorizedError } from "./errors.js";
import { sessionAccount } from "./session-guard.js";

// Safari's native HLS and <video> cannot attach the SPA's Authorization header.
// This separate grant authenticates only same-site media requests.
const lifetime = 8 * 3600;
const sign = (value: string) => createHmac("sha256", env.JWT_SECRET).update("player-v1:" + value).digest("base64url");

export function mediaGrant(request: FastifyRequest, reply: FastifyReply) {
  let token = "";
  if (request.userId) {
    const payload = [request.userId, request.user.tv ?? 0, Math.floor(Date.now() / 1000) + lifetime].join(".");
    token = payload + "." + sign(payload);
  }
  reply.header("set-cookie", `as_media=${token}; Path=/api/anime/; HttpOnly; SameSite=Strict; Max-Age=${token ? lifetime : 0}${isProduction ? "; Secure" : ""}`);
}

export async function requireMedia(request: FastifyRequest) {
  if (request.userId) return;
  const token = request.headers.cookie?.match(/(?:^|;\s*)as_media=([^;]+)/)?.[1] ?? "";
  const parts = /^([\w-]+)\.(\d+)\.(\d+)\.([\w-]{43})$/.exec(token);
  if (!parts || Number(parts[3]) <= Date.now() / 1000 ||
      !timingSafeEqual(Buffer.from(parts[4]!), Buffer.from(sign(token.slice(0, -44))))) throw new UnauthorizedError();
  const account = await sessionAccount(request.server.prisma, parts[1]!, Number(parts[2]));
  if (!account?.hasUsername) throw new UnauthorizedError();
  request.userId = parts[1];
}

export function guestWatch(response: WatchResponse): WatchResponse {
  // Whitelist the embed fields. Never expose a stream through a spread.
  const sources: WatchSource[] = (response.fallbackSources ?? [])
    .filter((s) => s.format === "iframe" && s.id.startsWith("kodik:"))
    .map(({ id, title, kind, embedUrl, iframeEpisodes, quality, episodesCount, stable }) =>
      ({ id, title, kind, embedUrl, iframeEpisodes, quality, episodesCount, stable, format: "iframe" }));
  return {
    available: sources.length > 0, provider: sources.length ? "kodik" : null,
    reason: sources.length ? "ok" : response.reason === "provider_error" ? "provider_error" : "not_found",
    sourcesPending: response.sourcesPending, sources,
  };
}
