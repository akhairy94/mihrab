import madinah from "../assets/madinah-pages.json";
import { normalizeArabic } from "./arabic";

export type MushafLine = {
  kind: "empty" | "surah" | "basmala" | "ayah";
  text: string;
};

export type SurahInfo = {
  number: number;
  name: string;
  englishName: string;
  revelationType: string;
  verses: number;
  page: number;
};

const data = madinah as {
  pages: MushafLine[][];
  versePages: Record<string, number>;
  surahs: SurahInfo[];
};

export const surahs = data.surahs;
export const pageCount = data.pages.length;

export function mushafPage(page: number): MushafLine[] {
  return data.pages[page - 1] ?? [];
}

export function pageForAyah(surah: number, ayah: number): number {
  return data.versePages[`${surah}:${ayah}`] ?? 1;
}

const juzStartPages = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];

const juzNames = [
  "الأول",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
  "العاشر",
  "الحادي عشر",
  "الثاني عشر",
  "الثالث عشر",
  "الرابع عشر",
  "الخامس عشر",
  "السادس عشر",
  "السابع عشر",
  "الثامن عشر",
  "التاسع عشر",
  "العشرون",
  "الحادي والعشرون",
  "الثاني والعشرون",
  "الثالث والعشرون",
  "الرابع والعشرون",
  "الخامس والعشرون",
  "السادس والعشرون",
  "السابع والعشرون",
  "الثامن والعشرون",
  "التاسع والعشرون",
  "الثلاثون",
];

export function surahForPage(page: number): SurahInfo {
  return surahs.find((surah) =>
    surah.page <= page && pageForAyah(surah.number, surah.verses) >= page,
  ) ?? surahs[0];
}

export function juzIndexForPage(page: number): number {
  let index = 0;
  for (let i = 0; i < juzStartPages.length; i += 1) {
    if (juzStartPages[i] <= page) index = i;
  }
  return index;
}

export function juzTitle(page: number): string {
  return `الجزء ${juzNames[juzIndexForPage(page)]}`;
}

export const juzEntries = juzStartPages.map((page, index) => ({
  number: index + 1,
  name: `الجزء ${juzNames[index]}`,
  page,
}));

// Standard Madinah Mushaf 60 Hizb starting pages (2 Ahzab per Juz).
const hizbStartPages = [
  1, 11, 22, 32, 42, 51, 62, 72, 82, 92,
  102, 111, 121, 132, 142, 151, 162, 173, 182, 192,
  201, 212, 222, 231, 242, 252, 262, 272, 282, 292,
  302, 312, 322, 332, 342, 352, 362, 371, 382, 392,
  402, 413, 422, 431, 442, 451, 462, 472, 482, 491,
  502, 513, 522, 531, 542, 553, 562, 572, 582, 591,
];

export const hizbEntries = hizbStartPages.map((page, index) => ({
  number: index + 1,
  juzNumber: Math.floor(index / 2) + 1,
  name: `الحزب ${index + 1}`,
  page,
}));

export function hizbForPage(page: number): number {
  let index = 0;
  for (let i = 0; i < hizbStartPages.length; i += 1) {
    if (hizbStartPages[i] <= page) index = i;
  }
  return index + 1;
}

export type VerseSearchHit = {
  page: number;
  surahName: string;
  juz: string;
  snippet: string;
};

let normalizedPagesCache: string[] | null = null;

function getNormalizedPages(): string[] {
  if (normalizedPagesCache) return normalizedPagesCache;
  normalizedPagesCache = data.pages.map((lines) =>
    normalizeArabic(
      lines
        .filter((line) => line.kind === "ayah")
        .map((line) => line.text)
        .join(" "),
    ),
  );
  return normalizedPagesCache;
}

/** Search across all 604 bundled Madinah Mushaf pages using Arabic-normalized matching. */
export function searchQuranPages(query: string, limit = 40): VerseSearchHit[] {
  const needle = normalizeArabic(query);
  if (needle.length < 2) return [];
  const normalizedPages = getNormalizedPages();
  const hits: VerseSearchHit[] = [];
  for (let i = 0; i < normalizedPages.length && hits.length < limit; i += 1) {
    if (!normalizedPages[i].includes(needle)) continue;
    const page = i + 1;
    const lines = data.pages[i];
    const matchLine =
      lines.find((line) => line.kind === "ayah" && normalizeArabic(line.text).includes(needle)) ??
      lines.find((line) => line.kind === "ayah");
    hits.push({
      page,
      surahName: surahForPage(page).name,
      juz: juzTitle(page),
      snippet: matchLine?.text ?? "",
    });
  }
  return hits;
}
