// Run from apps/api after installing the verified numeric WebP files in data/posters.
// Default is a dry run. Existing posters, including concurrent edits, are untouched.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import sharp from "sharp";
import { prisma } from "@animeshadow/db";

const empty = { imageUrl: null, imageLargeUrl: null };
const verified = new Map((await readFile("data/verified-null-covers.txt","utf8").catch(()=>""))
  .trim().split("\n").map(line => line.split("|")));
let found = 0, updated = 0;
try {
  const rows = await prisma.anime.findMany({ where: empty, select: { id: true } });
  for (const { id } of rows) {
    const name = id + ".webp";
    let url = "/api/posters/" + name;
    let bytes = await readFile(join("data","posters",name)).catch(() => null);
    if (!bytes) {
      url = verified.get(String(id));
      if (!url || !/^https:\/\/(s4\.anilist\.co\/file\/anilistcdn\/media\/anime\/cover|media\.kitsu\.app\/anime\/poster_images)\//.test(url)) continue;
      const hash = createHash("sha1").update(url).digest("hex");
      bytes = await readFile(join(process.env.IMAGE_CACHE_DIR ?? "cache/img",hash)).catch(() => null);
    }
    if (!bytes || !await sharp(bytes).resize(60).webp().toBuffer().catch(() => null)) continue;
    found++;
    if (process.argv.includes("--apply")) {
      const result = await prisma.anime.updateMany({ where: { id, ...empty }, data: { imageUrl: url, imageLargeUrl: url } });
      updated += result.count;
    }
  }
  console.log({ missing: rows.length, found, updated });
} finally { await prisma.$disconnect(); }
