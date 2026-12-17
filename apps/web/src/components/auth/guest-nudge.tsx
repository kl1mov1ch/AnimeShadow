import {
  BookmarkIcon,
  FolderHeartIcon,
  HistoryIcon,
  TrophyIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** What an account gives — the same list on the invite and the sign-up page. */
export const ACCOUNT_PERKS = [
  {
    icon: HistoryIcon,
    text: "Серии отмечаются сами — продолжишь с той же минуты на любом устройстве",
  },
  { icon: BookmarkIcon, text: "Свой список: смотрю, в планах, просмотрено — и оценки" },
  { icon: FolderHeartIcon, text: "Свои подборки, лайки и избранное" },
  { icon: TrophyIcon, text: "Уровни, достижения, приписки и свой профиль" },
] as const;

/** A compact line of the perks, ticked — for the sign-up page and the menu. */
export function PerksList({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-2.5", className)}>
      {ACCOUNT_PERKS.map(({ icon: Icon, text }, i) => (
        <li
          key={text}
          className="flex animate-in items-start gap-3 text-sm text-foreground/85 duration-500 fade-in-0 slide-in-from-left-2"
          style={{ animationDelay: `${i * 90}ms`, animationFillMode: "backwards" }}
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
            <Icon className="size-4" />
          </span>
          <span className="pt-1">{text}</span>
        </li>
      ))}
    </ul>
  );
}
