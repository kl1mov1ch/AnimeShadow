import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

type Row = { id: number; imageUrl: string | null; imageLargeUrl: string | null };
type Links = Record<string, string>;
const directory = join(process.cwd(), "data");
const ani = /^https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/anime\/cover\/(medium|large)\/[\w.-]+$/;
const kitsu = /^https:\/\/media\.kitsu\.app\/anime\/(?:poster_images\/\d+|\d+\/poster_image)\/[\w.-]+$/;
function publicLink(value: string | null | undefined) {
  if (!value?.startsWith("https://kitsu-production-media.s3.us-west-002.backblazeb2.com/")) return value;
  return "https://media.kitsu.app" + new URL(value).pathname;
}

async function readLinks(name: string): Promise<Links> {
  try {
    const data = JSON.parse(await readFile(join(directory, name), "utf8"));
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

/** Only exact MAL ids. Never use a title search or map character images or screenshots. */
export function coverIndex(rows: Row[], primary: Links, backup: Links, local = new Set<number>()) {
  const sources = new Map<number, string[]>();
  const reverse = new Map<string, number>();
  for (const row of rows) {
    const list = [publicLink(row.imageLargeUrl), primary[row.id], publicLink(row.imageUrl), backup[row.id]]
      .filter((u): u is string => !!u && (ani.test(u) || kitsu.test(u)));
    const urls = [...new Set(list)];
    sources.set(row.id, urls);
    for (const url of [...urls, row.imageUrl, row.imageLargeUrl]) {
      if (!url || !url.startsWith("https://")) continue;
      const previous = reverse.get(url);
      reverse.set(url, previous == null || previous === row.id ? row.id : 0);
    }
  }
  return (url: URL, width: number | null) => {
    const match = /(^|\.)shikimori\.(io|one|org|me)$/.test(url.hostname)
      && (/^\/system\/animes\/(?:original|preview|x96|x48)\/(\d+)\.\w+$/.exec(url.pathname)
        ?? /^\/uploads\/poster\/animes\/(\d+)\/[\w.-]+$/.exec(url.pathname));
    const id = match ? Number(match[1]) : reverse.get(url.href);
    const covers = id && sources.get(id);
    if (!id || !covers) return { urls: [] as URL[], localId: undefined };
    const localId = local.has(id) ? id : undefined;
    const candidates = match ? [...covers] : [...covers, url.href];
    if (match && url.pathname.includes("/original/") && (!width || width >= 640) && covers[0] && ani.test(covers[0]))
      candidates.unshift(covers[0].replace("/medium/", "/large/"));
    return { urls: [...new Set(candidates)].map((s) => new URL(s)), localId };
  };
}

export async function loadCoverIndex(rows: Row[]) {
  const files = await readdir(join(directory, "posters")).catch(() => [] as string[]);
  const local = new Set(files.filter(f => /^\d+\.webp$/.test(f)).map(f => parseInt(f, 10)));
  return coverIndex(rows, await readLinks("cover-map.json"), await readLinks("cover-kitsu.json"), local);
}
