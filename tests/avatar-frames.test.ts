import assert from "node:assert/strict";
import { test } from "node:test";
import { effectiveAvatarFrame } from "../packages/shared/src/profile.ts";
import { compactFrame } from "../apps/api/src/lib/compact-frame.ts";

test("full profiles and compact avatars agree on defaults, gifts and expired PRO", () => {
  const account = { earnedIds: [], level: 1, pro: false };
  for (const id of ["winter-kitsune","winter-okami","winter-ribbon","winter-shinobi","winter-daruma","winter-bells","winter-frost","winter-pine","winter-moon","winter-chime"]) {
    assert.equal(effectiveAvatarFrame(id, account), id);
    assert.equal(compactFrame({ avatarFrame: id, proSince: null }), id);
  }
  for (const id of [null, "none", "shadow-pro", "aurora", "shadow-standard"]) {
    assert.equal(effectiveAvatarFrame(id, account), "shadow-standard");
    assert.equal(compactFrame({ avatarFrame: id, proSince: null }), "shadow-standard");
  }
  for (const key of ["flare", "winter", "dragons", "grove", "dawn", "shinobi", "tide", "wish", "curse", "helm"]) {
    const id = "shadow-" + key;
    assert.equal(effectiveAvatarFrame(id, account), id);
    assert.equal(compactFrame({ avatarFrame: id, proSince: null }), id);
  }
  assert.equal(compactFrame({ avatarFrame: "shadow-pro", proSince: new Date() }), "shadow-pro");
});
