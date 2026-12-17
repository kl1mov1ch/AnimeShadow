import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { apiRequest } from "@/lib/api";
import { getVisitorId } from "@/lib/visitor";

const key = "as:visit-day";
let sentDay = -1;

// Count a browser once per Moscow day. No route history or leave events.
export function usePageviewBeacon(): void {
  const { pathname } = useLocation();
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
    const visit = () => {
      if (document.hidden) return;
      const day = Math.floor((Date.now() + 3 * 3_600_000) / 86_400_000);
      if (sentDay === day) return;
      try {
        if (localStorage.getItem(key) === String(day)) {
          sentDay = day;
          return;
        }
      } catch { /* Storage is optional. */ }
      sentDay = day;
      void apiRequest("/analytics/pageview", {
        method: "POST",
        body: { path: "/", visitorId: getVisitorId() },
      }).then(() => {
        try { localStorage.setItem(key, String(day)); } catch { /* Memory only. */ }
      }, () => { sentDay = -1; });
    };
    visit();
    document.addEventListener("visibilitychange", visit);
    return () => document.removeEventListener("visibilitychange", visit);
  }, [pathname]);
}
