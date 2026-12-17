import { PROMO } from "@animeshadow/shared";
import { useQuery } from "@tanstack/react-query";
import { PlayIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { PromoTimer } from "@/components/promo/promo-offer";
import { AccountPreview } from "./account-preview";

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
    <aside aria-label="Плеер AnimeShadow" className="relative mb-3 overflow-hidden rounded-2xl border border-primary/25 bg-card bg-[radial-gradient(ellipse_at_top_left,#b31b4038,transparent_72%)] p-3 sm:p-5">
      <button type="button" aria-label="Закрыть приглашение" className="absolute right-0 top-0 grid size-11 place-items-center rounded-xl text-muted-foreground hover:bg-white/10 hover:text-foreground"
        onClick={() => { setClosed(true); try { sessionStorage.setItem(dismissedKey, "1"); } catch { /* private browsing */ } }}>
        <XIcon className="size-4" />
      </button>
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        <div className="min-w-0 flex-1 basis-96">
          <div className="flex items-center gap-2 pr-7 sm:gap-4">
            <img alt="" src="/celestial/premium-star.webp" width="88" height="88" className="size-12 shrink-0 object-contain sm:size-20" />
            <div className="min-w-0">
              <h3 className="font-display text-sm leading-tight sm:text-xl">Плеер без рекламы</h3>
              <p className="mt-1 text-xs font-semibold text-amber-400 sm:text-sm">{PROMO.trialDays} дней PRO в подарок</p>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-foreground/85 sm:text-sm">Улучшение видео до 2К, фильтры картинки и свои комнаты.</p>
          {data && data.claimed > 0 && (
            <p className="mt-1 text-xs text-muted-foreground"><strong className="tabular-nums text-foreground">{data.claimed.toLocaleString("ru-RU")}</strong> {people(data.claimed)} уже {data.claimed % 10 === 1 && data.claimed % 100 !== 11 ? "получил" : "получили"} PRO в подарок. Забери и ты!</p>
          )}
          {campaign && (
            <div className="mt-2 flex w-fit flex-wrap items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-400/5 px-2 py-1 text-[11px] text-amber-300">
              Успей забрать подарок <PromoTimer until={new Date(end)} className="[&>span]:bg-black/40 [&>span]:text-amber-100" />
            </div>
          )}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:mr-5 sm:w-auto">
          <Link to="/register" state={state} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-2 text-center text-xs font-semibold text-primary-foreground hover:bg-primary/85 sm:px-4 sm:text-sm">
            <PlayIcon className="hidden size-4 shrink-0 fill-current sm:block" />
            <span>Зарегистрироваться<span className="hidden lg:inline"> и забрать PRO</span></span>
          </Link>
          <Link to="/login" state={state} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-xs hover:bg-secondary sm:text-sm">Войти</Link>
        </div>
      </div>
      <details className="mt-2 text-xs">
        <summary className="w-fit cursor-pointer py-1 text-muted-foreground hover:text-foreground">Kodik с рекламой или свой плеер?</summary>
        <p className="my-2 text-muted-foreground">Без регистрации доступен Kodik с рекламой, если у него есть эта серия. Зарегистрируйся бесплатно, чтобы включить плеер AnimeShadow и сохранять прогресс.</p>
        <AccountPreview compact />
      </details>
    </aside>
  );
}
