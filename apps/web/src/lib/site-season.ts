import type { SiteSeason } from "@animeshadow/shared";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "./api";

export const seasonKey = ["site-season"] as const;
export type SeasonSettings = { season: SiteSeason };

export function useSiteSeason() {
  return useQuery({
    queryKey: seasonKey,
    queryFn: ({ signal }) => apiRequest<SeasonSettings>("/site-season", { signal, cache: "no-store" }),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}
