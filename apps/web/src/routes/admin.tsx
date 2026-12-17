import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import {
  ChartLineIcon,
  CrownIcon,
  FlagIcon,
  GaugeIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  MessageSquareIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  TvIcon,
  UsersIcon,
} from "lucide-react";
import { Navigate, useSearchParams } from "react-router-dom";
import { AdminAnalyticsTab } from "@/components/admin/admin-analytics";
import { AdminComments } from "@/components/admin/admin-comments";
import { AdminMonitoringTab } from "@/components/admin/admin-monitoring";
import { AdminOverviewTab } from "@/components/admin/admin-overview";
import { AdminPartiesTab } from "@/components/admin/admin-parties";
import { AdminPro } from "@/components/admin/admin-pro";
import { AdminReports } from "@/components/admin/admin-reports";
import { LiveDot } from "@/components/admin/admin-ui";
import { AdminUsers } from "@/components/admin/admin-users";
import { PageHero } from "@/components/common/page-hero";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { useLocale, useT } from "@/i18n";
import { useAdminSummary } from "@/lib/query";
import { cn } from "@/lib/utils";

const TABS = ["overview", "analytics", "monitoring", "parties", "users", "pro", "comments", "reports"] as const;
type AdminTab = (typeof TABS)[number];

const TAB_ICONS: Record<AdminTab, LucideIcon> = {
  overview: LayoutDashboardIcon,
  analytics: ChartLineIcon,
  monitoring: GaugeIcon,
  parties: TvIcon,
  users: UsersIcon,
  pro: CrownIcon,
  comments: MessageSquareIcon,
  reports: FlagIcon,
};

function isAdminTab(value: string | null): value is AdminTab {
  return (TABS as readonly string[]).includes(value ?? "");
}

export function Component() {
  const { status, user } = useAuth();
  if (status === "loading") {
    return (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }
  // Cosmetic only — every /admin/* endpoint re-checks the role server-side.
  if (status !== "authenticated" || user?.role !== "ADMIN") return <Navigate to="/" replace />;
  return <AdminPanel />;
}

/**
 * The admin page, rebuilt: the site's own hero on top, the sections as one
 * sticky tab strip under it (it was a sidebar that took a sixth of the width
 * away from the tables), and the overview and monitoring written around the
 * split that matters now — signed-in visitors next to guests.
 */
function AdminPanel() {
  const t = useT();
  const { locale } = useLocale();
  const client = useQueryClient();
  const refreshing = useIsFetching({ queryKey: ["admin"] }) > 0;
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: AdminTab = isAdminTab(tabParam) ? tabParam : "overview";
  // A few counts for the badges and pills — not the whole overview, which
  // only its own tab loads.
  const overview = useAdminSummary();

  const counts: Partial<Record<AdminTab, number>> = overview.data
    ? { users: overview.data.users, comments: overview.data.comments, reports: overview.data.reportsOpen }
    : {};
  const today = overview.data?.today;
  const updatedAt = overview.dataUpdatedAt
    ? new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(overview.dataUpdatedAt)
    : null;

  const select = (next: AdminTab) => setSearchParams(next === "overview" ? {} : { tab: next }, { replace: true, preventScrollReset: true });

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5">
      <PageHero icon={ShieldCheckIcon} eyebrow={t("admin.x.eyebrow")} title={t("admin.title")} lead={t("admin.subtitle")}>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {updatedAt && (
            <span className="text-xs text-muted-foreground">
              {t("admin.updated")} <span className="tabular-nums text-foreground">{updatedAt}</span>
            </span>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void client.invalidateQueries({ queryKey: ["admin"] })}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-60"
          >
            <RefreshCwIcon className={cn("size-3.5", refreshing && "animate-spin")} />
            {t("admin.refresh")}
          </button>
        </div>
      </PageHero>

      {tab === "overview" && (
        <section aria-label="Статистика за сегодня" className="space-y-3">
          <div>
            <h2 className="font-display text-lg">Сегодня</h2>
            <p className="text-sm text-muted-foreground">С 00:00 по Москве. Гости считаются по браузерам.</p>
          </div>
          {overview.isError && <p role="status" className="text-sm text-muted-foreground">Не удалось обновить цифры. Нажмите «Обновить».</p>}
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {[
              ["Всего посетителей", today && today.registered + today.guests],
              ["Зашли с аккаунтом", today?.registered],
              ["Гости", today?.guests],
              ["Новые регистрации", today?.signups],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-xl border border-border bg-card px-3 py-3 sm:px-4">
                <dt className="text-xs leading-snug text-muted-foreground sm:text-sm">{label}</dt>
                <dd className="mt-1 font-display text-xl tabular-nums sm:text-2xl">{value?.toLocaleString(locale) ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <nav
        aria-label={t("admin.title")}
        // Pinned under the header on a computer; on a phone it scrolls away
        // with the page instead of covering the cards under it.
        className="-mx-1 flex gap-1 overflow-x-auto rounded-xl border border-[var(--accent-line-soft)] bg-background/95 p-1 [scrollbar-width:none] md:sticky md:top-[4.5rem] md:z-20"
      >
        {TABS.map((value) => {
          const Icon = TAB_ICONS[value];
          const active = tab === value;
          const count = counts[value];
          return (
            <button
              key={value}
              type="button"
              onClick={() => select(value)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all",
                active
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary",
              )}
            >
              <Icon className="size-4" />
              {t(`admin.tabs.${value}` as "admin.tabs.users")}
              {count != null && !(value === "reports" && count === 0) && (
                <span
                  className={cn(
                    "rounded px-1.5 text-[10px] tabular-nums",
                    active ? "bg-black/20" : value === "reports" ? "bg-rose-500 font-bold text-white" : "bg-primary/10 text-primary",
                  )}
                >
                  {count.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div key={tab} className="min-w-0 animate-in fade-in-0 duration-300">
        {tab === "overview" && <AdminOverviewTab />}
        {tab === "analytics" && <AdminAnalyticsTab />}
        {tab === "monitoring" && <AdminMonitoringTab />}
        {tab === "parties" && <AdminPartiesTab />}
        {tab === "users" && <AdminUsers />}
        {tab === "pro" && <AdminPro />}
        {tab === "comments" && <AdminComments />}
        {tab === "reports" && <AdminReports />}
      </div>
    </div>
  );
}
