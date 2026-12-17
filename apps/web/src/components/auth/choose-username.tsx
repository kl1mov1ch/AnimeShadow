import { usernameSchema } from "@animeshadow/shared";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useSetUsername } from "@/lib/query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ChooseUsername() {
  const { updateUser, logout } = useAuth();
  const save = useSetUsername();
  const [message, setMessage] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = usernameSchema.safeParse(new FormData(event.currentTarget).get("username"));
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Проверь ник");
      return;
    }
    setMessage("");
    save.mutate(parsed.data, {
      onSuccess: (profile) => updateUser({ username: profile.username }),
      onError: (error) => setMessage(error.message),
    });
  };
  return (
    <form onSubmit={submit} className="w-full max-w-sm rounded-3xl border bg-card p-6 shadow-2xl">
      <span className="font-display text-sm text-primary">AnimeShadow</span>
      <h1 className="mt-3 font-display text-2xl">Выбери свой @ник</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Ник нужен для входа в аккаунт и поиска друзей. Он выбирается один раз. Имя в профиле останется прежним.</p>
      <label htmlFor="handle" className="mt-6 block text-sm font-medium">Твой ник</label>
      <Input id="handle" className="mt-2 h-12 text-base" name="username" autoComplete="username"
        autoCapitalize="none" spellCheck={false} maxLength={21} placeholder="@shadow_07" required aria-describedby="handle-help" />
      <p id="handle-help" className="mt-2 text-xs text-muted-foreground">3–20 символов. Латинские буквы, цифры и _.</p>
      {message && <p className="mt-3 text-sm text-destructive" role="alert">{message}</p>}
      <Button className="mt-6 h-11 w-full" type="submit" disabled={save.isPending}>Сохранить и продолжить</Button>
      <Button variant="ghost" className="mt-2 w-full" type="button" disabled={save.isPending} onClick={logout}>Выйти из аккаунта</Button>
    </form>
  );
}
