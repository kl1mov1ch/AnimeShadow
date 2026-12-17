import fp from "fastify-plugin";
import { env } from "../config/env.js";
import { createServices, type Services } from "../services/container.js";

declare module "fastify" {
  interface FastifyInstance {
    services: Services;
  }
}

export default fp(
  async (fastify) => {
    const services = createServices({
      prisma: fastify.prisma,
      logger: fastify.log,
      cacheTtlSeconds: env.ANIME_CACHE_TTL_SECONDS,
      proForAll: env.PRO_FOR_ALL && env.NODE_ENV !== "production",
      translate: {
        enabled: env.TRANSLATE_ENABLED,
        email: env.MYMEMORY_EMAIL,
      },
      shikimori: {
        baseUrl: env.SHIKIMORI_BASE_URL,
        userAgent: env.SHIKIMORI_USER_AGENT,
      },
      watch: {
        kodikToken: env.KODIK_API_TOKEN,
        kodikBase: env.KODIK_API_BASE,
        allohaToken: env.ALLOHA_TOKEN,
        embedTemplate: env.WATCH_EMBED_TEMPLATE,
        directProviders: env.WATCH_DIRECT_PROVIDERS,
      },
      telegramBotToken: env.TELEGRAM_BOT_TOKEN,
      telegramPolling: env.TELEGRAM_BOT_POLLING ?? env.NODE_ENV === "production",
      telegramApiUrl: env.TELEGRAM_API_URL,
      vapid: { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT },
      traceMoeApiKey: env.TRACE_MOE_API_KEY,
      adminEmails: env.ADMIN_EMAILS,
      email: {
        apiKey: env.RESEND_API_KEY,
        logCodes: env.NODE_ENV === "development",
        gmail: env.GMAIL_ADDRESS && env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN
          ? { address: env.GMAIL_ADDRESS, clientId: env.GMAIL_CLIENT_ID, clientSecret: env.GMAIL_CLIENT_SECRET, refreshToken: env.GMAIL_REFRESH_TOKEN }
          : undefined,
        from: env.EMAIL_FROM,
        appUrl: env.APP_URL,
      },
    });
    fastify.decorate("services", services);
    await services.party.restore();
    fastify.addHook("preClose", async () => { await services.party.dispose(); });
    // Page views waiting in memory are written before the database goes.
    fastify.addHook("onClose", async () => {
      services.heroClips.close();
      await services.analytics.close();
      await services.adminPrisma.$disconnect();
    });
  },
  { name: "services", dependencies: ["prisma"] },
);
