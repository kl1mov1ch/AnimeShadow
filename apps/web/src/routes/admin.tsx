import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_MAIL_RETENTION_DAYS, type AdminMailEvent, type AdminToday } from "@animeshadow/shared";
import { RefreshCwIcon } from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AdminSeason } from "@/components/admin/admin-season";
import { AdminComments } from "@/components/admin/admin-comments";
import { AdminPartiesTab } from "@/components/admin/admin-parties";
import { AdminPro } from "@/components/admin/admin-pro";
import { AdminReports } from "@/components/admin/admin-reports";
import { AdminUsers } from "@/components/admin/admin-users";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import { watchTimeLabel } from "@/lib/watch-leaderboard";

const tabs = [
  ["overview", "Сегодня"], ["season", "Оформление"], ["mail", "Письма"], ["users", "Пользователи"],
  ["pro", "Премиум"], ["comments", "Комментарии"], ["reports", "Жалобы"], ["parties", "Комнаты"],
] as const;

const mailKinds = {
  SIGNUP: "Регистрация", RECOVERY: "Сброс пароля", VERIFY_EMAIL: "Подтверждение почты",
};
const mailStatuses = {
  SENT: { label: "Принято почтой", style: "text-emerald-500" },
  FAILED: { label: "Ошибка отправки", style: "text-destructive" },
  DISABLED: { label: "Отправка отключена", style: "text-muted-foreground" },
};
const mailTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow", dateStyle: "short", timeStyle: "short",
});

export function Component() {
  const { status, user } = useAuth();
  if (status === "loading") return <Skeleton className="h-48 w-full rounded-2xl" />;
  if (status !== "authenticated" || user?.role !== "ADMIN") return <Navigate to="/" replace />;
  return <AdminPanel />;
}

function AdminPanel() {
  const [params, setParams] = useSearchParams();
  const tab = tabs.find(([name]) => name === params.get("tab"))?.[0] ?? "overview";
  const client = useQueryClient();
  const refreshing = useIsFetching({ queryKey: ["admin"] }) > 0;
  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl">Админка</h1>
        <button type="button" disabled={refreshing} onClick={() => void client.invalidateQueries({ queryKey: ["admin"] })}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-secondary disabled:opacity-60">
          <RefreshCwIcon className={cn("size-4", refreshing && "animate-spin")} />
          Обновить
        </button>
      </header>
      <nav aria-label="Разделы админки" className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
        {tabs.map(([name, label]) => (
          <button key={name} type="button" aria-current={tab === name ? "page" : undefined}
            onClick={() => setParams(name === "overview" ? {} : { tab: name }, { replace: true, preventScrollReset: true })}
            className={cn("min-h-10 rounded-lg px-3 text-sm font-medium", tab === name
              ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
            {label}
          </button>
        ))}
      </nav>
      <div className="min-w-0" key={tab}>
        {tab === "overview" && <Today />}
        {tab === "season" && <AdminSeason />}
        {tab === "mail" && <Mail />}
        {tab === "users" && <AdminUsers />}
        {tab === "pro" && <AdminPro />}
        {tab === "comments" && <AdminComments />}
        {tab === "reports" && <AdminReports />}
        {tab === "parties" && <AdminPartiesTab />}
      </div>
    </div>
  );
}

function Today() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "today"],
    queryFn: ({ signal }) => apiRequest<AdminToday>("/admin/today", { signal }),
    staleTime: 60_000,
  });
  const stats = data && [
    ["Смотрели с аккаунта", data.viewers.toLocaleString("ru-RU")],
    ["Просмотр аккаунтами", watchTimeLabel(data.accountSeconds)],
    ["Просмотр гостями", watchTimeLabel(data.guestSeconds)],
    ["Новые регистрации", data.signups.toLocaleString("ru-RU")],
  ];
  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-lg">Просмотр за сегодня</h2>
        <p className="text-sm text-muted-foreground">С 00:00 по Москве</p>
      </div>
      {isError && <p role="status" className="text-sm text-destructive">Не удалось обновить статистику.</p>}
      {isPending && <Skeleton className="h-40 rounded-xl" />}
      {stats && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map(([label, amount]) => (
            <div key={label} className="min-w-0 rounded-xl border border-border bg-card p-3">
              <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
              <dd className="mt-1 break-words text-base font-semibold tabular-nums sm:text-xl">{amount}</dd>
            </div>
          ))}
        </dl>
      )}
      {data && (
        <section className="rounded-xl border border-border bg-card">
          <div className="px-4 py-3">
            <h3 className="font-semibold">Кто сколько посмотрел</h3>
            {data.viewers > data.users.length && (
              <p className="text-sm text-muted-foreground">Первые {data.users.length} из {data.viewers} аккаунтов по времени просмотра.</p>
            )}
          </div>
          {data.users.length ? (
            <ol className="divide-y border-t border-border">
              {data.users.map(({ id, displayName, username, seconds }) => (
                <li key={id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <Link to={username ? `/profile/${username}` : `/people/${id}`} className="min-w-0 hover:text-primary">
                    <span className="block truncate font-medium">{displayName}</span>
                    {username && <span className="block truncate text-xs text-muted-foreground">@{username}</span>}
                  </Link>
                  <span className="shrink-0 tabular-nums">{watchTimeLabel(seconds)}</span>
                </li>
              ))}
            </ol>
          ) : <p className="px-4 pb-4 text-sm text-muted-foreground">Сегодня ещё нет просмотров с аккаунта.</p>}
        </section>
      )}
    </section>
  );
}

function Mail() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "mail"],
    queryFn: ({ signal }) => apiRequest<AdminMailEvent[]>("/admin/mail", { signal }),
    staleTime: 20_000,
  });
  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-lg">Регистрация и восстановление</h2>
        <p className="text-sm text-muted-foreground">Последние 100 отправок за {ADMIN_MAIL_RETENTION_DAYS} дней. Почтовый сервис подтверждает приём письма к отправке.</p>
      </div>
      {isError && <p role="status" className="text-sm text-destructive">Не удалось обновить список писем.</p>}
      {isPending && <Skeleton className="h-40 rounded-xl" />}
      {data?.length === 0 && <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Новых отправок пока нет.</p>}
      {!!data?.length && (
        <ul className="divide-y rounded-xl border border-border bg-card">
          {data.map((event) => (
            <li key={event.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
              <span className="break-all font-medium">{event.recipient}</span>
              <span>{mailKinds[event.kind]}</span>
              <span className={mailStatuses[event.status].style}>{mailStatuses[event.status].label}</span>
              <time dateTime={event.createdAt} className="text-xs text-muted-foreground tabular-nums">{mailTime.format(new Date(event.createdAt))} МСК</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
