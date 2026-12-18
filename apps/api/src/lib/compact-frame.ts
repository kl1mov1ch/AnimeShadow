import { proActive } from "./pro.js";

export const compactFrameSelect = {
  avatarFrame: true,
  proSince: true,
  proUntil: true,
  trialUntil: true,
} as const;

// Saving validates unlocks. A temporary subscription can expire after that.
export function compactFrame(user: Parameters<typeof proActive>[0] & { avatarFrame: string | null }) {
  const id = user.avatarFrame;
  if (!id || id === "none" || ((id === "shadow-pro" || id === "aurora") && !proActive(user))) {
    return "shadow-standard";
  }
  return id;
}
