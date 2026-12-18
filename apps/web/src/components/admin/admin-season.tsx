import type { SiteSeason } from "@animeshadow/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { seasonKey, useSiteSeason, type SeasonSettings } from "@/lib/site-season";
import { Festoon } from "../layout/season-art";

const themes = [
  ["default", "Обычный", "Звёздное небо и метеоры", "shadow-standard"],
  ["winter", "Новый год", "Снег, сугробы и огоньки", "winter-pine"],
  ["halloween", "Хэллоуин", "Тыквы, летучие мыши и искры", "shadow-halloween-pumpkin"],
] as const;

export function AdminSeason() {
  const client = useQueryClient();
  const { data, isError } = useSiteSeason();
  const [picked, setPicked] = useState<SiteSeason>();
  const current = data?.season;
  const selection = picked ?? current;
  const update = useMutation({
    mutationFn: (season: SiteSeason) => apiRequest<SeasonSettings>("/admin/site-season", {
      method: "PATCH", body: { season },
    }),
    onSuccess: async (settings) => {
      await client.cancelQueries({ queryKey: seasonKey });
      client.setQueryData(seasonKey, settings);
      setPicked(undefined);
      toast.success("Оформление сайта изменено");
    },
    onError: () => toast.error("Не удалось сохранить оформление. Попробуйте ещё раз."),
  });
  return (
    <section className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div>
        <h2 className="font-display text-xl">Оформление сайта</h2>
        <p className="mt-1 text-sm text-muted-foreground">Изменения увидят все посетители. На открытых страницах тема обновится в течение минуты.</p>
      </div>
      <fieldset disabled={update.isPending || !current} className="grid gap-3 md:grid-cols-3">
        <legend className="sr-only">Сезонная тема</legend>
        {themes.map(([id, name, description, art]) => (
          <label key={id} className="group relative grid cursor-pointer overflow-hidden rounded-xl border border-border bg-background has-[:checked]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
            <input type="radio" name="site-season" className="peer sr-only" value={id} checked={selection === id} onChange={() => setPicked(id)} />
            <span className="absolute right-3 top-8 z-10 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 peer-checked:opacity-100"><CheckIcon size={15} /></span>
            <div className="relative grid h-36 place-items-center bg-[#10101c] pt-4">
              <img src="/celestial/sky-mobile.webp" alt="" className="absolute inset-0 size-full object-cover opacity-50" />
              <div className="absolute inset-x-0 top-0"><Festoon season={id} /></div>
              <img src={`/frames/${art}-thumb.webp`} alt="" className="relative size-24 motion-safe:transition-transform group-hover:scale-105" />
            </div>
            <div className="p-4">
              <strong className="text-sm">{name}</strong>
              {id === current && <span className="ml-2 text-xs text-emerald-500">На сайте</span>}
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            </div>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="min-h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!selection || current === selection || update.isPending}
          onClick={() => selection && update.mutate(selection)}>
          {update.isPending ? "Сохраняем…" : "Применить для всех"}
        </button>
        <p className="text-xs text-muted-foreground" role="status">{isError ? "Не удалось загрузить текущую тему." : "Обычная тема отключает праздничный декор. Подарочные рамки останутся в профилях."}</p>
      </div>
    </section>
  );
}
