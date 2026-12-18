import type { MyProfile } from "@animeshadow/shared";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckIcon, MinusIcon } from "lucide-react";
import { ProfileLights, type Decor, decorations, Charm } from "@/components/layout/holiday-charms";
import { Button } from "@/components/ui/button";
import { useUpdateProfile } from "@/lib/query";
import { imageSrc } from "@/lib/format";

export function DecorPicker({ profile }: { profile: MyProfile }) {
  const saved = profile.layout.decor ?? "none";
  const [picked, setPicked] = useState<Decor>(saved);
  const update = useUpdateProfile();
  const client = useQueryClient();
  function save() {
    update.mutate({ layout: { ...profile.layout, decor: picked } }, {
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: ["profile"] });
        toast.success(picked === "none" ? "Декор снят" : "Профиль украшен");
      },
      onError: () => toast.error("Не удалось сохранить декор"),
    });
  }
  return <section className="space-y-3 pb-3" aria-label="Декор профиля">
    <div className="relative isolate flex h-36 items-end overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-rose-950 p-4 text-white">
      {profile.bannerUrl && <img alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-50" src={imageSrc(profile.bannerUrl)} />}
      <ProfileLights decor={picked} />
      <strong className="truncate font-display text-lg">{profile.displayName}</strong>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">Гирлянду и игрушки увидят гости профиля. Наведи мышь на игрушку, чтобы её раскачать.</p>
    <div className="grid grid-cols-2 gap-2">
      {(Object.keys(decorations) as Decor[]).map(d =>
        <button key={d} type="button" aria-pressed={picked === d} disabled={update.isPending} onClick={() => setPicked(d)}
          className="relative grid min-h-20 place-items-center rounded-xl border border-border bg-background/40 p-2 text-xs font-medium aria-pressed:border-primary aria-pressed:bg-primary/10">
          {d === picked && <CheckIcon size={15} className="absolute right-2 top-2 text-primary" />}
          <span className="flex h-10 items-center justify-center">
            {d === "none" ? <MinusIcon /> : decorations[d].toys.slice(0,3).map((index,i) =>
              <span className="relative size-9" key={i}><Charm index={index} /></span>)}
          </span>
          {decorations[d].name}
        </button>)}
    </div>
    <div className="sticky bottom-0 bg-background/90 py-2">
      <Button className="w-full" disabled={saved === picked || update.isPending} onClick={save}>
        {update.isPending ? "Сохраняем…" : saved === picked ? "Выбрано" : picked === "none" ? "Снять декор" : "Применить декор"}
      </Button>
    </div>
  </section>;
}
