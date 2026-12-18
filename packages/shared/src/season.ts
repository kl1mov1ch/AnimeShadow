import { z } from "zod";

export const siteSeasonSchema = z.object({
  season: z.enum(["default", "winter", "halloween"]),
}).strict();

export type SiteSeason = z.infer<typeof siteSeasonSchema>["season"];
