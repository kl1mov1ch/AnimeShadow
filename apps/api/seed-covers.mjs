// Run from apps/api with a file of MAL ids, or without arguments to update from the catalogue.
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
await mkdir("data", { recursive: true });
const file = "data/cover-map.json";
const covers = JSON.parse(await readFile(file, "utf8").catch(() => "{}"));
async function catalogIds() {
  const { prisma } = await import("@animeshadow/db");
  try {
    const rows = await prisma.anime.findMany({ select: { id:true, imageLargeUrl:true }, orderBy:{ members:"desc" } });
    return rows.filter(r => !r.imageLargeUrl?.includes("s4.anilist.co")).map(r => r.id);
  } finally { await prisma.$disconnect(); }
}
const input = process.argv[2] ? (await readFile(process.argv[2], "utf8")).trim().split(/\s+/).map(Number) : await catalogIds();
const ids = input.filter(id => Number.isSafeInteger(id) && id > 0 && !covers[id]);
let retries = 0;
const query = "query($ids:[Int]){Page(perPage:50){media(type:ANIME,idMal_in:$ids){idMal coverImage{large extraLarge}}}}";
for (let i=0; i<ids.length;) {
  const batch = ids.slice(i,i+50);
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method:"POST", headers:{"content-type":"application/json"},
      body:JSON.stringify({query,variables:{ids:batch}}), signal:AbortSignal.timeout(12000)
    });
    if (res.status===429 && retries++ < 4) { await wait(1000*(Number(res.headers.get("retry-after"))||65)); continue; }
    if (!res.ok) throw Error(String(res.status));
    const {data} = await res.json();
    for (const {idMal,coverImage} of data.Page.media) {
      const url = coverImage?.large || coverImage?.extraLarge;
      if (batch.includes(idMal) && url?.startsWith("https://s4.anilist.co/file/anilistcdn/media/anime/cover/")) covers[idMal]=url;
    }
    await writeFile(file+".next",JSON.stringify(covers));
    await rename(file+".next",file);
    retries=0;
    i+=batch.length;
    console.log("processed",i,"of",ids.length,"covers",Object.keys(covers).length);
    await wait(Number(res.headers.get("x-ratelimit-remaining"))===0 ? 62000 : 2150);
  } catch(e) { if (++retries>4) throw e; console.log("retry",e.message); await wait(12000); }
}
