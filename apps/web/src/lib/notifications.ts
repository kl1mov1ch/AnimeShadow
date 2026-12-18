import type { AppNotification } from "@animeshadow/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "./api";

/** The bell's number: one cheap count, refreshed every two minutes and on returning to the tab. */
export function useBellSummary() {
  const { status } = useAuth();
  return useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: ({ signal }) => apiRequest<{ unread: number; release?: string }>("/me/notifications/unread", { signal }),
    enabled: status === "authenticated",
    refetchInterval: 2 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
}

export function useUnreadNotifications() {
  const summary = useBellSummary();
  return { data: summary.data?.unread };
}

export interface SiteUpdate {
  theme?: "winter";
  id: string;
  date: string;
  title: string;
  art: string;
  changes: [string, string][];
}

export function useSiteUpdates(release: string | undefined, open: boolean) {
  return useQuery({
    queryKey: ["site-updates", release],
    queryFn: ({ signal }) => apiRequest<{ updates: SiteUpdate[] }>("/me/site-updates", { signal }),
    enabled: open && !!release,
    staleTime: 300_000,
  });
}

export function useNotifications(enabled = true) {
  const { status } = useAuth();
  return useQuery({
    queryKey: ["notifications", "list"],
    queryFn: ({ signal }) => apiRequest<{ items: AppNotification[]; unread: number }>("/me/notifications", { signal }),
    enabled: enabled && status === "authenticated",
    staleTime: 30_000,
  });
}

export function useMarkNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { ids?: string[]; animeId?: number }) =>
      apiRequest<{ marked: number }>("/me/notifications/read", { method: "POST", body: input }),
    onSuccess: (r) => {
      if (r.marked > 0) void client.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useDeleteNotifications() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) => apiRequest<{ deleted: number }>(`/me/notifications${id ? `/${encodeURIComponent(id)}` : ""}`, { method: "DELETE" }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["notifications"] }); },
  });
}

/** "Вышла 12 серия" / "Вышли серии 11–12". */
export function episodeLine(n: Pick<AppNotification, "episode" | "fromEpisode">): string {
  return n.fromEpisode != null ? `Доступны серии ${n.fromEpisode}–${n.episode}` : `Доступна ${n.episode} серия`;
}

/** Where a notification leads: the title, on the first new episode. */
export function notificationHref(n: AppNotification): string {
  return `/anime/${n.anime.slug || n.anime.id}?ep=${n.fromEpisode ?? n.episode}#watch`;
}
