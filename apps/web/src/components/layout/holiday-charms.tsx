import type { ProfileLayout } from "@animeshadow/shared";
import { useEffect, useRef, type CSSProperties } from "react";
import { LogoGlyph } from "@/components/brand/logo-glyph";
import "./holiday-charms.css";

export const decorations = {
  none: { name: "Без декора", toys: [] },
  ruby: { name: "Рубиновая ночь", toys: [0,5,2,0,5] },
  ice: { name: "Первый снег", toys: [1,4,1,2,1] },
  moon: { name: "Лунный сад", toys: [3,4,2,4,3] },
  mix: { name: "Все игрушки", toys: [0,1,2,3,4,5] },
};
export type Decor = NonNullable<ProfileLayout["decor"]>;

// One pointer listener for the entire page. Decorative layers never receive clicks.
const charms = new Set<HTMLElement>();
let raf = 0;
function bump(e: PointerEvent) {
  if (raf || e.pointerType !== "mouse" || !e.movementX && !e.movementY) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector('.site-scenery:is([data-paused=true],[data-save-data=true])')) return;
    for (const toy of charms) {
      const box = toy.getBoundingClientRect();
      if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;
      const dx = e.clientX - (box.left + box.width/2);
      const dy = e.clientY - (box.top + box.height/2);
      const inside = Math.hypot(dx,dy) < box.width*.77;
      if (inside && !toy.dataset.hit) {
        const angle = Math.sign(e.movementX || -dx || 1) * Math.min(42, 18 + Math.hypot(e.movementX,e.movementY));
        const surface = toy.firstElementChild;
        surface?.getAnimations().forEach(a => a.cancel());
        surface?.animate([0, -angle, angle*.61, -angle*.32, angle*.13, 0].map(a => ({
          transform: "rotate(" + a + "deg)", easing: "ease-in-out",
        })), { duration: 1250 });
        toy.dataset.hit = "true";
      } else if (!inside) delete toy.dataset.hit;
    }
  });
}

export function Charm({ index, falling, style }: { index: number; falling?: boolean; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    charms.add(node);
    if (charms.size === 1) window.addEventListener("pointermove", bump, { passive: true });
    return () => {
      charms.delete(node);
      if (!charms.size) {
        window.removeEventListener("pointermove", bump);
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
  }, []);
  return (
    <span ref={ref} aria-hidden className={falling ? "as-charm winter-charm" : "as-charm"} style={style}>
      <span className="as-charm-face" style={{ backgroundPosition: ((index % 3) * 50) + "% " + (index < 3 ? 0 : 100) + "%" }}>
        {(index === 0 || index === 4) && <span className="as-seal"><LogoGlyph className="size-[77%]" /></span>}
      </span>
    </span>
  );
}

export function ProfileLights({ decor, compact = false }: { decor?: Decor; compact?: boolean }) {
  if (!decor || decor === "none") return null;
  const toys = decorations[decor].toys;
  const colors = ["#ff637c", "#b2efff", "#ffcb81", "#da9fff", "#89b9ff", "#ffb25d"];
  return (
    <div aria-hidden className={"profile-lights" + (compact ? " profile-lights-mini" : "")} data-decor={decor}>
      <svg viewBox="0 0 400 48" preserveAspectRatio="none">
        <path d="M0 0Q200 74 400 0" fill="none" stroke="#382832" strokeWidth="3" />
        <path d="M0 0Q200 74 400 0" fill="none" stroke="#eec084" strokeWidth="1" />
      </svg>
      {Array.from({ length: 19 }, (_, i) => {
        const x = (i+1)/20;
        const top = 308.33*x*(1-x);
        return <span key={i} className="profile-lamp" style={{left:x*100+"%", top:top+"%", color:colors[toys[i%toys.length]!], animationDelay:-.61*i+"s"}} />;
      })}
      {toys.map((n,i) => {
        const x = .08+.84*i/(toys.length-1);
        return <Charm key={i} index={n} style={{
          left:x*100+"%", top:308.33*x*(1-x)+"%", animationDelay:-1.3*i+"s",
          "--length": (i%2 ? 10 : 3)+"px",
        } as CSSProperties}/>;
      })}
    </div>
  );
}
