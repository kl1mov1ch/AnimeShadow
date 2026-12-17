import { useQuery } from "@tanstack/react-query";
import { RefreshCwIcon } from "lucide-react";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { useLocale } from "@/i18n";
import { apiRequest } from "@/lib/api";

export function Component() {
  const { status, user } = useAuth();
  if (status === "loading") return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (status !== "authenticated" || user?.role !== "ADMIN") return <Navigate to="/" replace />;
  return <Today />;
}

function Today() {
  const { locale } = useLocale();
  const ru = locale === "ru";
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["admin", "today"],
    queryFn: ({ signal }) => apiRequest<{ visitors: number; seconds: number }>("/admin/today", { signal }),
    staleTime: 60_000,
  });
  const minutes = Math.floor((data?.seconds ?? 0) / 60);
  return (
    <section className="mx-auto max-w-xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl">{ru ? "Аналитика" : "Analytics"}</h1>
        <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
          <RefreshCwIcon className={isFetching ? "size-4 animate-spin" : "size-4"} />
          {ru ? "Обновить" : "Refresh"}
        </Button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{ru ? "Сегодня с 00:00 по Москве" : "Today since midnight in Moscow"}</p>
      {isError && <p role="alert" className="mt-4">{ru ? "Не удалось обновить данные" : "Update failed"}</p>}
      {data ? (
        <dl className="mt-6 divide-y border-y text-sm [&>div]:flex [&>div]:flex-wrap [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-2 [&>div]:py-4 [&_dd]:text-xl [&_dd]:font-semibold [&_dd]:tabular-nums">
          <div><dt>{ru ? "Уникальные посетители" : "Unique visitors"}</dt><dd>{data.visitors.toLocaleString(locale)}</dd></div>
          <div><dt>{ru ? "Общее время просмотра" : "Total watch time"}</dt>
            <dd>{Math.floor(minutes / 60)} {ru ? "ч" : "h"} {minutes % 60} {ru ? "мин" : "min"}</dd>
          </div>
        </dl>
      ) : isFetching && <Skeleton className="mt-6 h-32" />}
    </section>
  );
}
