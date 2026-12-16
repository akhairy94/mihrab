import madinah from "../assets/madinah-pages.json";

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
