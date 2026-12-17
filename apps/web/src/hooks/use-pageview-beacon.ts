import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { apiRequest } from "@/lib/api";

export function useTitleViewBeacon(): void {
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

}
