import assert from "node:assert/strict";
import { test } from "node:test";
import { coverIndex } from "../apps/api/src/lib/cover-index.ts";
import { profileLayoutSchema } from "../packages/shared/src/profile.ts";

const original = "https://shikimori.io/system/animes/original/21.jpg?1718520367";
const preview = "https://shikimori.io/system/animes/preview/21.jpg";
const backup = "https://media.kitsu.app/anime/poster_images/12/medium.jpg";
const primary = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-ELSYx3yMPcKM.jpg";
const row = { id: 21, imageUrl: preview, imageLargeUrl: original };

test("cover lookup handles both sizes, old timestamps and exact ids", () => {
  const index = coverIndex([row], {21:primary}, {21:backup});
  assert.deepEqual(index(new URL(original),480).urls.map(u=>u.href),[primary,backup]);
  assert.deepEqual(index(new URL(preview),null).urls.map(u=>u.href),[primary,backup]);
  assert.equal(index(new URL(original),960).urls[0]?.href,primary.replace("/medium/","/large/"));
  assert.equal(index(new URL(original.replace("21.jpg","22.jpg")),480).urls.length,0);
  assert.equal(index(new URL(original.replace("animes","screenshots")),480).urls.length,0);
});
test("local covers need an exact match and untrusted hosts are excluded", () => {
  const index = coverIndex([row], {21:"https://bad.example/file.jpg"}, {}, new Set([21]));
  assert.equal(index(new URL(original),480).localId,21);
  assert.equal(index(new URL(original),480).urls.length,0);
  assert.equal(index(new URL(original.replace("shikimori.io","example.org")),480).localId,undefined);
});
test("an existing AniList cover also serves the Shikimori preview", () => {
  const index = coverIndex([{...row,imageLargeUrl:primary}], {}, {21:backup});
  assert.equal(index(new URL(preview),240).urls[0]?.href,primary);
  assert.deepEqual(index(new URL(primary),240).urls.map(u => u.href),[primary,backup]);
});
test("profiles accept the new decorations without invalidating old layouts", () => {
  const old = { order: [], hidden: [] };
  assert.ok(profileLayoutSchema.safeParse(old).success);
  for(const decor of ["none","ruby","moon","ice","mix"]) {
    assert.equal(profileLayoutSchema.parse({...old,decor}).decor,decor);
  }
  assert.equal(profileLayoutSchema.safeParse({...old,decor:"invalid"}).success,false);
});

test("new upload paths and public Kitsu previews use the same verified cover", () => {
  const alt = "https://shikimori.io/uploads/poster/animes/21/file.jpeg";
  const kitsu = "https://media.kitsu.app/anime/1223/poster_image/a1.jpg";
  const index = coverIndex([{id:21,imageUrl:kitsu,imageLargeUrl:primary}],{},{});
  for (const path of [alt,kitsu]) assert.equal(index(new URL(path),480).urls[0]?.href,primary);
  assert.equal(index(new URL(alt.replace("/21/","/999/")),480).urls.length,0);
});
