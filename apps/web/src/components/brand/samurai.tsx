import { useEffect, useRef } from "react";
import { LogoGlyph } from "./logo-glyph";
import "./samurai.css";

export function Samurai({ branded = false }: { branded?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      node.style.removeProperty("--eye-x");
      node.style.removeProperty("--eye-y");
    };
    function look(e: PointerEvent) {
      if (frame || reduced.matches || e.pointerType !== "mouse") return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const box = node!.getBoundingClientRect();
        if (!box.width || box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) return;
        const dx = e.clientX - (box.left + box.width * .49);
        const dy = e.clientY - (box.top + box.height * .68);
        const scale = 23 / Math.max(box.width * .6, Math.hypot(dx, dy));
        node!.style.setProperty("--eye-x", dx * scale + "%");
        node!.style.setProperty("--eye-y", dy * scale + "%");
      });
    }
    window.addEventListener("pointermove", look, { passive:true });
    document.documentElement.addEventListener("pointerleave", reset);
    reduced.addEventListener("change", reset);
    return () => {
      window.removeEventListener("pointermove", look);
      document.documentElement.removeEventListener("pointerleave", reset);
      reduced.removeEventListener("change", reset);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <span ref={ref} className="as-samurai" aria-hidden>
      <img src="/covers/samurai.webp" alt="" />
      {branded && <span className="samurai-crest"><LogoGlyph className="size-[80%]" /></span>}
      <span className="samurai-eye" /><span className="samurai-eye" />
    </span>
  );
}
