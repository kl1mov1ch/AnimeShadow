import "./art-controls";
import { FrameRing, hasFrame } from "./frame-fx";
import type { ReactNode } from "react";
import { avatarFrameFit, shadowFrame } from "@/lib/avatar-frames";

/** Small lists use the thumbnail without observers or a separate animation loop. */
export function CompactAvatarFrame({ frame, children, hidden = false, anonymous = false }: {
  frame?: string | null | undefined;
  children: ReactNode;
  hidden?: boolean;
  anonymous?: boolean;
}) {
  if (anonymous) return <>{children}</>;
  if (frame && hasFrame(frame)) {
    return <span className="relative inline-grid shrink-0" style={hidden ? { visibility: "hidden" } : undefined}><FrameRing frame={frame} />{children}</span>;
  }
  const art = shadowFrame(frame) ?? shadowFrame("shadow-standard");
  if (!art) return <>{children}</>;
  const { scale, x, y } = avatarFrameFit(art.id);
  return (
    <span className="relative inline-grid shrink-0 place-items-center align-middle" style={hidden ? { visibility: "hidden" } : undefined}>
      {children}
      <img
        src={art.asset.replace(".webp", "-thumb.webp")}
        alt="" aria-hidden draggable={false} loading="lazy"
        className="frame-mini-motion pointer-events-none absolute z-[1] max-w-none object-contain"
        style={{
          width: `${scale * 100}%`, height: `${scale * 100}%`,
          left: `${50 - (50 + x) * scale}%`, top: `${50 - (50 + y) * scale}%`,
        }}
      />
    </span>
  );
}
