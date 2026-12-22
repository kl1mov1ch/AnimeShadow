import { PROMO } from "@animeshadow/shared";
import { useQuery } from "@tanstack/react-query";
import { GiftIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { PromoTimer } from "@/components/promo/promo-offer";
import "./guest-player-banner.css";

const dismissedKey = "as.player-invite.closed";

function people(total: number) {
  const count = total % 100;
  return count < 11 || count > 14
    ? (total % 10 >= 2 && total % 10 <= 4 ? "человека" : "человек")
    : "человек";
}

export function GuestPlayerBanner() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  const [closed, setClosed] = useState(() => {
    try { return sessionStorage.getItem(dismissedKey) === "1"; } catch { return false; }
  });
  const visible = status === "anonymous" && !closed;
  const { data } = useQuery({
    queryKey: ["community-size"], enabled: visible, staleTime: 300_000, retry: false,
    queryFn: ({ signal }) => apiRequest<{ claimed: number; endsAt: string | null }>("/community-size", { signal }),
  });
  const [expired, setExpired] = useState(false);
  const end = data?.endsAt ? Date.parse(data.endsAt) : 0;
  useEffect(() => {
    if (!end || end <= Date.now()) return;
    const id = window.setTimeout(() => setExpired(true), end - Date.now());
    return () => clearTimeout(id);
  }, [end]);
  const campaign = !expired && end > Date.now() && end - Date.now() <= 5 * 86_400_000;
  if (!visible) return null;
  const state = { from: pathname + search + "#watch" };
  return (
    <aside aria-label="Плеер AnimeShadow" className="player-present">
      <button type="button" aria-label="Закрыть приглашение" className="absolute right-0 top-0 z-10 grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-white/10 hover:text-foreground"
        onClick={() => { setClosed(true); try { sessionStorage.setItem(dismissedKey, "1"); } catch { /* private browsing */ } }}>
        <XIcon className="size-4" />
      </button>
      <div className="present-layout">
        <div className="present-art" aria-hidden>
          <img alt="" src="/celestial/pro-gift.webp" width="900" height="600" decoding="async" />
          {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ left: (18 + i * 31 % 68) + "%", top: (16 + i * 19 % 65) + "%", animationDelay: -i * .53 + "s" }} />)}
        </div>
        <div className="present-copy">
          <p className="present-kicker"><GiftIcon size={16}/> Подарок за регистрацию</p>
          <h3 className="font-display">{PROMO.trialDays} дней <em>PRO</em> в подарок</h3>
          <p className="present-note">Смотри без рекламы. В режиме «Как фильм» выбери несколько серий подряд с пропуском отмеченных заставок.</p>
          {data && data.claimed > 0 && (
            <p className="mt-2 text-xs text-[#e2d4d9]"><strong className="tabular-nums text-white">{data.claimed.toLocaleString("ru-RU")}</strong> {people(data.claimed)} уже {data.claimed % 10 === 1 && data.claimed % 100 !== 11 ? "получил" : "получили"} PRO.</p>
          )}
          {campaign && (
            <div className="mt-2 flex w-fit flex-wrap items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-400/5 px-2 py-1 text-[11px] text-amber-300">
              Успей забрать подарок <PromoTimer until={new Date(end)} className="[&>span]:bg-black/40 [&>span]:text-amber-100" />
            </div>
          )}
        </div>
        <div className="present-actions">
          <Link to="/register" state={state} className="claim-pro"><GiftIcon size={18} />Забрать PRO</Link>
          <Link to="/login" state={state} className="present-login">Войти</Link>
        </div>
      </div>
    </aside>
  );
}
