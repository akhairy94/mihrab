import type { MushafLine } from "./quran";

export type ShapedLine = [number, number, number, number, number[]];
export type ComputedLine = {
  left: number;
  bottom: number;
  right: number;
  top: number;
  path: string;
};

export type PageGeometry = {
  shaped: (ComputedLine | null)[];
  ayahWidth: number;
  ayahTop: number;
  ayahBottom: number;
};

const CHUNK_SIZE = 50;
const PAGE_CACHE_LIMIT = 18;

let outlinesCache: Record<number, string> | null = null;
const pageCache = new Map<number, PageGeometry>();

function getOutlines(): Record<number, string> {
  if (!outlinesCache) {
    outlinesCache = require("../assets/mushaf-chunks/outlines.json") as Record<number, string>;
  }
  return outlinesCache;
}

// Metro requires static require() paths, so each 50-page chunk is loaded lazily on first access.
function loadChunk(chunkIndex: number): (ShapedLine | null)[][] {
  switch (chunkIndex) {
    case 0: return require("../assets/mushaf-chunks/chunk-00.json");
    case 1: return require("../assets/mushaf-chunks/chunk-01.json");
    case 2: return require("../assets/mushaf-chunks/chunk-02.json");
    case 3: return require("../assets/mushaf-chunks/chunk-03.json");
    case 4: return require("../assets/mushaf-chunks/chunk-04.json");
    case 5: return require("../assets/mushaf-chunks/chunk-05.json");
    case 6: return require("../assets/mushaf-chunks/chunk-06.json");
    case 7: return require("../assets/mushaf-chunks/chunk-07.json");
    case 8: return require("../assets/mushaf-chunks/chunk-08.json");
    case 9: return require("../assets/mushaf-chunks/chunk-09.json");
    case 10: return require("../assets/mushaf-chunks/chunk-10.json");
    case 11: return require("../assets/mushaf-chunks/chunk-11.json");
    case 12: return require("../assets/mushaf-chunks/chunk-12.json");
    default: return [];
  }
}

function composePath(glyphs: number[], outlines: Record<number, string>): string {
  let path = "";
  for (let i = 0; i < glyphs.length; i += 3) {
    path += `M${glyphs[i + 1]} ${glyphs[i + 2]}${outlines[glyphs[i]]}`;
  }
  return path;
}

export function getPageGeometry(page: number, lines: MushafLine[]): PageGeometry {
  const cached = pageCache.get(page);
  if (cached) {
    // Refresh LRU recency.
    pageCache.delete(page);
    pageCache.set(page, cached);
    return cached;
  }

  const outlines = getOutlines();
  const pageIndex = page - 1;
  const chunkIndex = Math.floor(pageIndex / CHUNK_SIZE);
  const offset = pageIndex % CHUNK_SIZE;
  const rawLines = loadChunk(chunkIndex)[offset] ?? [];

  const shaped = rawLines.map((line) =>
    line
      ? {
          left: line[0],
          bottom: line[1],
          right: line[2],
          top: line[3],
          path: composePath(line[4], outlines),
        }
      : null,
  );

  let ayahWidth = 0;
  let ayahTop = 0;
  let ayahBottom = 0;
  shaped.forEach((line, index) => {
    if (!line || lines[index]?.kind !== "ayah") return;
    ayahWidth = Math.max(ayahWidth, line.right - line.left);
    ayahTop = Math.max(ayahTop, line.top);
    ayahBottom = Math.min(ayahBottom, line.bottom);
  });

  const computed: PageGeometry = { shaped, ayahWidth, ayahTop, ayahBottom };
  pageCache.set(page, computed);
  if (pageCache.size > PAGE_CACHE_LIMIT) {
    const oldest = pageCache.keys().next().value;
    if (typeof oldest === "number") pageCache.delete(oldest);
  }
  return computed;
}
