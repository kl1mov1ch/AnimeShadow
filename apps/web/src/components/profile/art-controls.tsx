import { useSyncExternalStore } from "react";
import "./art-controls.css";

const key = "as:art-effects";
const modes = ["Движение", "Свет"] as const;
let disabled = 0;
const listeners = new Set<() => void>();

function apply() {
  document.documentElement.toggleAttribute("data-art-still", !!(disabled & 1));
  document.documentElement.toggleAttribute("data-art-dim", !!(disabled & 2));
}

if (typeof document !== "undefined") {
  try { disabled = Number(localStorage.getItem(key)) & 3; } catch { /* session only */ }
  apply();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function ArtControls() {
  const settings = useSyncExternalStore(subscribe, () => disabled, () => 0);
  return <div role="group" aria-label="Эффекты рамок в этом браузере" className="art-controls">
    {modes.map((label, index) => <button key={label} type="button" aria-pressed={!(settings & (1 << index))}
      onClick={() => {
        disabled ^= 1 << index;
        apply();
        try { localStorage.setItem(key, String(disabled)); } catch { /* session only */ }
        listeners.forEach(fn => fn());
      }}>{label}</button>)}
  </div>;
}
