import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowDownIcon, LoaderCircleIcon } from "lucide-react";

export function PullRefresh() {
  const client = useQueryClient();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!matchMedia("(display-mode: standalone)").matches &&
        !(navigator as Navigator & { standalone?: boolean }).standalone) return;
    let origin: Touch | undefined;
    let distance = 0;
    let next = 0;
    let loading = false;
    const cancel = () => {
      origin = undefined;
      distance = 0;
      setPull(0);
    };
    const start = (e: TouchEvent) => {
      cancel();
      if (/^\/(anime|watch|party|rooms?)\//.test(location.pathname) || loading || Date.now() < next || window.scrollY > 0 || e.touches.length !== 1 ||
          document.querySelector('[role="dialog"], [role="alertdialog"], iframe[src*="kodik"]') ||
          !(e.target instanceof Element) || e.target.closest("input,textarea,select,[contenteditable=true]")) return;
      for (let el: Element | null = e.target; el; el = el.parentElement) {
        if (el.scrollTop > 0) return;
      }
      origin = e.touches[0];
    };
    const move = (e: TouchEvent) => {
      if (!origin) return;
      const t = e.touches[0];
      if (!t || e.touches.length !== 1) return cancel();
      const y = t.clientY - origin.clientY;
      if (y < 0 || Math.abs(t.clientX - origin.clientX) > y || window.scrollY > 0) return cancel();
      distance = Math.min(1, y / 108);
      setPull(distance);
    };
    const end = () => {
      const ready = distance === 1;
      cancel();
      if (!ready) return;
      next = Date.now() + 30000;
      loading = true;
      setBusy(true);
      void client.refetchQueries({ type: "active", stale: true }, { cancelRefetch: false })
        .finally(() => { loading = false; setBusy(false); });
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", cancel);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", cancel);
    };
  }, [client]);
  if (!pull && !busy) return null;
  return (
    <div role="status" aria-label={busy ? "Обновление" : "Потяните вниз"}
      className="pointer-events-none fixed left-1/2 z-[80] grid size-11 -translate-x-1/2 place-items-center rounded-full border border-primary/40 bg-background text-primary shadow-xl"
      style={{ top: `calc(env(safe-area-inset-top) + ${(busy ? 1 : pull) * 112 - 44}px)` }}>
      {busy ? <LoaderCircleIcon className="motion-safe:animate-spin" /> : <ArrowDownIcon style={{ transform: `rotate(${pull * 180}deg)` }} />}
    </div>
  );
}
