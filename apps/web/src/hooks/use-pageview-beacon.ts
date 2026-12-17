import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { getVisitorId } from "@/lib/visitor";

const dayMs = 86_400_000;
const moscowOffset = 3 * 3_600_000;
const inFlight = new Set<string>();
const recorded = new Map<string, number>();

export function usePageviewBeacon(): void {
  const { pathname } = useLocation();
  const { status, user } = useAuth();
  const audience = status === "authenticated" ? user?.id : null;
  const title = /^\/anime\/(\d+)/.exec(pathname)?.[1];
  const lastTitle = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (lastTitle.current === title) return;
    lastTitle.current = title;
    if (title) void apiRequest("/analytics/title", {
      method: "POST", body: { id: Number(title) },
    }).catch(() => undefined);
  }, [title]);

  useEffect(() => {
    if (status === "loading") return;

    // A guest who signs in can report again. Reports stay once daily for
    // each browser and account, and the server deduplicates across devices.
    const key = audience ? `as:visit-day:${audience}` : "as:visit-day";
    const visit = () => {
      if (document.hidden || inFlight.has(key)) return;
      const day = Math.floor((Date.now() + moscowOffset) / dayMs);
      if (recorded.get(key) === day) return;
      try {
        if (localStorage.getItem(key) === String(day)) return;
      } catch { /* Storage is optional. */ }
      inFlight.add(key);
      void apiRequest("/analytics/pageview", {
        method: "POST",
        body: { path: "/", visitorId: getVisitorId() },
      }).then(() => {
        recorded.set(key, day);
        try { localStorage.setItem(key, String(day)); } catch { /* Memory only. */ }
      }).catch(() => undefined).finally(() => inFlight.delete(key));
    };

    let midnight: ReturnType<typeof setTimeout>;
    const visitAndSchedule = () => {
      visit();
      midnight = setTimeout(visitAndSchedule, dayMs - (Date.now() + moscowOffset) % dayMs + 50);
    };
    visitAndSchedule();
    document.addEventListener("visibilitychange", visit);
    return () => {
      clearTimeout(midnight);
      document.removeEventListener("visibilitychange", visit);
    };
  }, [pathname, status, audience]);
}
