import { Samurai } from "./brand/samurai";
import { ProfileLights } from "./layout/holiday-charms";
import { GiftIcon, SnowflakeIcon, SparklesIcon, ImageIcon, PaletteIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { AppNotification } from "@animeshadow/shared";
import { BellIcon, CheckCheckIcon, PlayIcon, Trash2Icon, XIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useHeaderOverlay } from "@/hooks/use-header-overlay";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/use-auth";
import { imageSrc } from "@/lib/format";
import {
  episodeLine,
  notificationHref,
  useMarkNotificationsRead,
  useNotifications,
  useBellSummary,
  useSiteUpdates,
  type SiteUpdate,
  useDeleteNotifications,
} from "@/lib/notifications";
import { cn } from "@/lib/utils";

function ago(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин назад`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  return d === 1 ? "вчера" : `${d} дн. назад`;
}

/** One line: poster, title, which episodes, when — unread ones marked. */
export function NotificationRow({ n, onOpen, className }: { n: AppNotification; onOpen?: () => void; className?: string }) {
  const mark = useMarkNotificationsRead();
  const remove = useDeleteNotifications();
  return (
    <div className={cn("flex min-w-0 items-center rounded-xl", !n.read && "bg-primary/[0.08]", className)}>
    <Link
      to={notificationHref(n)}
      onClick={() => {
        if (!n.read) mark.mutate({ animeId: n.anime.id });
        onOpen?.();
      }}
      className={cn(
        "group flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-foreground/[0.06]",
      )}
    >
      <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
        {n.anime.imageUrl && <img src={imageSrc(n.anime.imageUrl)} alt="" loading="lazy" className="size-full object-cover" />}
        <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <PlayIcon className="size-4 fill-white text-white" />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{n.anime.titleLocalized || n.anime.title}</span>
        <span className={cn("text-xs", n.read ? "text-muted-foreground" : "font-semibold text-primary")}>{episodeLine(n)}</span>
        <span className="text-[10.5px] text-muted-foreground">{ago(n.createdAt)}</span>
      </span>
      {!n.read && <span className="size-2 shrink-0 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]" aria-label="Новое" />}
    </Link>
      <button type="button" aria-label={`Удалить уведомление: ${n.anime.titleLocalized || n.anime.title}`} disabled={remove.isPending}
        onClick={() => remove.mutate(n.id, { onError: () => toast.error("Не получилось удалить уведомление") })}
        className="mr-1 grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-40 sm:size-9">
        <XIcon className="size-4" />
      </button>
    </div>
  );
}

/**
 * The bell in the header: how many new episodes are waiting, the list a
 * click away, "read all". Once a visit, if there are new ones, a
 * notification says so on arrival.
 */
export function NotificationBell({ className, children, side, onOpenChange }: { className?: string; children?: ReactNode; side?: "top" | "bottom"; onOpenChange?: (open: boolean) => void }) {
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<SiteUpdate | null>(null);
  useHeaderOverlay(open || !!detail);
  const { data: summary } = useBellSummary();
  const unread = summary?.unread ?? 0;
  const release = summary?.release;
  const { data: history, isError: historyError, isPending: loadingUpdates } = useSiteUpdates(release, open);
  const releaseKey = user && release ? `as:patch:${release}:${user.id}` : "";
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const sync = () => {
      try { setFresh(!!releaseKey && !localStorage.getItem(releaseKey)); }
      catch { setFresh(false); }
    };
    sync();
    window.addEventListener("as:patch-read", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("as:patch-read", sync);
      window.removeEventListener("storage", sync);
    };
  }, [releaseKey]);
  const changeOpen = (value: boolean) => {
    setOpen(value);
    onOpenChange?.(value);
  };
  const showUpdate = (entry: SiteUpdate) => {
    changeOpen(false);
    setDetail(entry);
    if (entry.id === release && fresh) {
      setFresh(false);
      try { localStorage.setItem(releaseKey, "1"); } catch { /* private browsing */ }
      window.dispatchEvent(new Event("as:patch-read"));
    }
  };
  const remove = useDeleteNotifications();
  const count = unread + Number(fresh);
  const { data } = useNotifications(open);
  const mark = useMarkNotificationsRead();
  const greeted = useRef(false);

  // Once per visit: "new episodes are out" — straight to the list.
  useEffect(() => {
    if (greeted.current || !user || unread <= 0) return;
    greeted.current = true;
    const key = `as:notif-greeted:${user.id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Fine — said again next page.
    }
    toast.info(unread === 1 ? "Вышла новая серия" : `Новых серий: ${unread}`, {
      description: "Из аниме в вашем списке",
      action: { label: "Показать", onClick: () => navigate("/library#new-episodes") },
    });
  }, [unread, user, navigate]);

  if (status !== "authenticated") return null;
  const items = data?.items ?? [];

  return (
    <>
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={count > 0 ? `Уведомления: ${count} новых` : "Уведомления"}
          className={cn(
            "relative grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground",
            className,
          )}
        >
          {children ?? <BellIcon className={cn("size-[18px]", unread > 0 && "text-foreground")} />}
          {count > 0 && (
            <span className="absolute right-0 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-background">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" side={side} sideOffset={8} collisionPadding={12} className="flex max-h-[var(--radix-popover-content-available-height)] w-[min(24rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden p-0">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3.5 py-3">
          <p className="text-sm font-semibold">Уведомления</p>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => mark.mutate({})}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <CheckCheckIcon className="size-3.5" />
              Прочитать серии
            </button>
          )}
        </div>
        <div className="max-h-[min(26rem,60dvh)] min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain p-1.5">
          {release && <section aria-label="Обновления сайта" className="mb-2 rounded-xl border border-primary/20 bg-gradient-to-br from-primary/10 to-transparent p-2">
            <h3 className="px-1 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Обновления сайта</h3>
            {loadingUpdates && <p className="p-2 text-xs">Загрузка…</p>}
            {historyError && <p className="p-2 text-xs">Не удалось загрузить обновления. Откройте уведомления позже.</p>}
            {history?.updates.map((entry) => (
              <button key={entry.id} type="button" onClick={() => showUpdate(entry)}
                className={cn("flex w-full items-center gap-2 rounded-lg p-1.5 text-left hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-primary",entry.theme === "winter" && "mb-1 border border-rose-300/20 bg-gradient-to-r from-rose-500/15 to-indigo-500/10 py-2")}>
                {entry.theme === "winter" ? <span className="w-14 shrink-0"><Samurai branded /></span> : <img src={entry.art} alt="" className="size-11 shrink-0" />}
                <span className="min-w-0 text-[13px] font-semibold">
                  <span className="mb-0.5 flex items-center gap-2 text-[11px] font-normal text-muted-foreground">
                    {entry.date.split("-").reverse().join(".")}
                    {entry.id === release && fresh && <span className="font-semibold text-primary">Новое</span>}
                  </span>
                  {entry.title}
                  {entry.theme === "winter" && <span className="mt-1 block text-xs font-medium text-primary">10 рамок и 4 набора игрушек →</span>}
                </span>
              </button>
            ))}
          </section>}
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
              <BellIcon className="size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Новых серий пока нет</p>
              <p className="text-xs text-muted-foreground">
                Когда новая серия появится для просмотра на сайте, она появится здесь. Следим за аниме из «Смотрю», «В планах» и «Отложено».
              </p>
            </div>
          ) : (
            items.map((n) => <NotificationRow key={n.id} n={n} onOpen={() => changeOpen(false)} />)
          )}
        </div>
        {items.length > 0 && <button type="button" disabled={remove.isPending}
          onClick={() => remove.mutate(undefined, { onError: () => toast.error("Не получилось очистить уведомления") })}
          className="flex w-full shrink-0 items-center justify-center gap-2 border-t border-border/60 px-3 py-2.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground disabled:opacity-40">
          <Trash2Icon className="size-3.5" /> Очистить серии
        </button>}
        <div className="grid shrink-0 grid-cols-2 border-t border-border/60 text-xs font-medium text-muted-foreground">
          <Link
            to="/library#new-episodes"
            onClick={() => changeOpen(false)}
            className="px-3.5 py-2.5 text-center transition-colors hover:text-foreground"
          >
            Все в «Моём списке»
          </Link>
          <Link
            to="/profile?studio=notify"
            onClick={() => changeOpen(false)}
            className="border-l border-border/60 px-3.5 py-2.5 text-center transition-colors hover:text-foreground"
          >
            Telegram и push
          </Link>
        </div>
      </PopoverContent>
    </Popover>
    <Dialog open={!!detail} onOpenChange={(value) => { if (!value) setDetail(null); }}>
      {detail?.theme === "winter" ? <WinterLetter entry={detail} close={() => setDetail(null)} /> : detail && <DialogContent className="gap-0 overflow-y-auto p-0 sm:max-w-[30rem]">
        <div className="relative isolate overflow-hidden rounded-t-2xl bg-card px-5 pb-5 pt-6">
          <img src="/celestial/milky-way.webp" alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-25" />
          <img src={detail.art} alt="" className="mb-2 size-16" />
          <DialogDescription className="text-xs">Обновление AnimeShadow · {detail.date.split("-").reverse().join(".")}</DialogDescription>
          <DialogTitle className="mt-1 text-xl leading-tight">{detail.title}</DialogTitle>
        </div>
        <dl className="divide-y divide-border/60 px-5 pb-3">
          {detail.changes.map(([label, text]) => <div key={label} className="py-3">
            <dt className="text-sm font-semibold text-primary">{label}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-foreground/85">{text}</dd>
          </div>)}
        </dl>
      </DialogContent>}
    </Dialog>
    </>
  );
}

const winterIcons = [GiftIcon, SnowflakeIcon, SparklesIcon, ImageIcon];
function WinterLetter({ entry, close }: { entry: SiteUpdate; close: () => void }) {
  return (
    <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-3xl border-rose-300/20 bg-[#10101e] p-0 text-white sm:max-w-[32rem] [&_[data-slot=dialog-close]]:rounded-full [&_[data-slot=dialog-close]]:bg-black/65 [&_[data-slot=dialog-close]]:text-white">
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="relative isolate overflow-hidden bg-gradient-to-t from-[#10101e] via-[#20142c] to-indigo-950">
          <img alt="" src="/celestial/milky-way.webp" className="absolute inset-0 -z-10 size-full object-cover opacity-45" />
          <div className="absolute inset-x-0 top-0 right-12"><ProfileLights decor="mix" compact /></div>
          <div className="flex items-end justify-between gap-1 bg-gradient-to-t from-[#10101e] to-transparent px-4 pt-14 sm:px-6">
            <div className="min-w-0 pb-3">
              <DialogDescription className="text-[11px] font-medium text-[#ffc786]">{entry.date.split("-").reverse().join(".")} · Обновление</DialogDescription>
              <DialogTitle className="mt-1 font-display text-base min-[370px]:text-xl leading-tight tracking-tight sm:text-[27px]">{entry.title}</DialogTitle>
            </div>
            <span className="w-[30%] max-w-32 shrink-0"><Samurai branded /></span>
          </div>
        </div>
        <div className="mx-4 flex items-center justify-evenly gap-1 rounded-2xl border border-white/10 bg-gradient-to-br from-rose-500/10 to-indigo-500/15 py-3 sm:mx-6" aria-hidden>
          {["kitsune","okami","ribbon","moon","chime"].map(name =>
            <img key={name} alt="" src={`/frames/winter-${name}-thumb.webp`} className="aspect-square w-[17%] max-w-[70px] object-contain" />
          )}
        </div>
        <dl className="space-y-4 p-4 sm:px-6">
          {entry.changes.map(([label, text], i) => {
            const Icon = winterIcons[i] ?? SparklesIcon;
            return <div key={label} className="relative pl-9">
              <dt className="text-sm font-bold"><Icon className="absolute left-0 top-0 size-6 rounded-lg bg-rose-400/10 p-1 text-[#ff829f]" />{label}</dt>
              <dd className="mt-1 text-[13px] leading-relaxed text-[#c7c7d9]">{text}</dd>
            </div>;
          })}
        </dl>
      </div>
      <div className="shrink-0 border-t border-white/10 px-4 py-3 sm:px-6">
        <Link to="/profile?studio=look" onClick={close} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#ff5576] px-2 text-center text-sm font-bold text-[#200916] transition-colors hover:bg-[#ff839b]">
          <PaletteIcon className="size-4 shrink-0" />Перейти в оформление профиля
        </Link>
      </div>
    </DialogContent>
  );
}
