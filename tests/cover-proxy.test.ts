import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

test("poster proxy falls through on a failed source, caches results and serves local WebP", async t => {
  const require = createRequire(new URL("../apps/api/package.json",import.meta.url));
  const root = await mkdtemp(join(tmpdir(),"covers-"));
  const cwd = process.cwd();
  const originalFetch = globalThis.fetch;
  const app = require("fastify")();
  t.after(async () => {
    await app.close();
    process.chdir(cwd);
    globalThis.fetch = originalFetch;
    await rm(root,{recursive:true,force:true});
  });
  process.chdir(root);
  process.env.DATABASE_URL = "postgresql://localhost/test";
  process.env.JWT_SECRET = "test".repeat(12);
  process.env.IMAGE_CACHE_DIR = join(root,"cache");
  const { imageRoutes } = await import("../apps/api/src/routes/image.ts");
  const path = join(root,"data","posters");
  await mkdir(path,{recursive:true});
  const image = await require("sharp")({create:{width:40,height:60,channels:3,background:"#782511"}}).webp().toBuffer();
  await writeFile(join(path,"22.webp"),image);
  const primary = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-test.jpg";
  const backup = "https://media.kitsu.app/anime/poster_images/12/medium.jpg";
  await writeFile("data/cover-map.json",JSON.stringify({21:primary}));
  await writeFile("data/cover-kitsu.json",JSON.stringify({21:backup}));
  app.decorate("prisma",{anime:{findMany:async()=>[21,22].map(id=>({id,imageUrl:null,imageLargeUrl:null}))}});
  const calls:string[] = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    return String(url) === backup ? new Response(image,{headers:{"content-type":"image/webp"}}) : new Response("no",{status:502});
  };
  await app.register(imageRoutes);
  const url = (id:number) => "/img?w=480&u="+encodeURIComponent("https://shikimori.io/system/animes/original/"+id+".jpg?17");
  const first = await app.inject({url:url(21)});
  assert.equal(first.statusCode,200);
  assert.equal(first.headers["content-type"],"image/webp");
  assert.equal((await app.inject({url:url(21)})).headers["x-cache"],"HIT");
  assert.equal((await app.inject({url:url(22)})).headers["x-cache"],"LOCAL");
  assert.equal((await app.inject({url:"/posters/22.webp"})).statusCode,200);
  assert.equal((await app.inject({url:"/posters/foo.webp"})).statusCode,404);
  assert.deepEqual(calls,[primary,backup]);
});
