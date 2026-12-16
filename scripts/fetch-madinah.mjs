import { writeFileSync } from "node:fs";

const BASMALA = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

const chapterPayload = await getJson("https://api.quran.com/api/v4/chapters?language=ar");
const names = Object.fromEntries(chapterPayload.chapters.map((chapter) => [chapter.id, `سورة ${chapter.name_arabic}`]));

async function loadPage(pageNumber) {
  const payload = await getJson(
    `https://api.quran.com/api/v4/verses/by_page/${pageNumber}?words=true&word_fields=text_uthmani,line_number&per_page=300`,
  );
  const lines = Array.from({ length: 15 }, () => ({ kind: "empty", text: "" }));
  const versePages = {};
  const starts = [];
  for (const verse of payload.verses) {
    versePages[verse.verse_key] = pageNumber;
    const [surah, ayah] = verse.verse_key.split(":").map(Number);
    if (ayah === 1) starts.push({ surah, line: verse.words[0].line_number });
    for (const word of verse.words) {
      const line = lines[word.line_number - 1];
      line.kind = "ayah";
      line.text = line.text ? `${line.text} ${word.text_uthmani}` : word.text_uthmani;
    }
  }
  for (const start of starts) {
    const empties = [];
    for (let index = start.line - 2; index >= 0; index -= 1) {
      if (lines[index].kind === "ayah") break;
      empties.push(index);
    }
    empties.reverse();
    if (empties.length >= 1) lines[empties[0]] = { kind: "surah", text: names[start.surah] };
    if (empties.length >= 2 && start.surah !== 9) lines[empties[1]] = { kind: "basmala", text: BASMALA };
  }
  return { lines, versePages };
}

const pages = [];
const versePages = {};
const queue = Array.from({ length: 604 }, (_, index) => index + 1);
let cursor = 0;

async function worker() {
  while (cursor < queue.length) {
    const pageNumber = queue[cursor];
    cursor += 1;
    let lastError;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const page = await loadPage(pageNumber);
        pages[pageNumber - 1] = page.lines;
        Object.assign(versePages, page.versePages);
        lastError = undefined;
        break;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
    if (lastError) throw lastError;
    if (pageNumber % 50 === 0) console.log(`page ${pageNumber}`);
  }
}

await Promise.all(Array.from({ length: 6 }, () => worker()));
if (pages.some((page) => !page)) throw new Error("missing pages");

const surahs = chapterPayload.chapters.map((chapter) => ({
  number: chapter.id,
  name: `سورة ${chapter.name_arabic}`,
  englishName: chapter.name_simple,
  revelationType: chapter.revelation_place === "makkah" ? "Meccan" : "Medinan",
  verses: chapter.verses_count,
  page: versePages[`${chapter.id}:1`] ?? 1,
}));

writeFileSync(
  new URL("../assets/madinah-pages.json", import.meta.url),
  JSON.stringify({ pages, versePages, surahs }),
);
console.log("verses", Object.keys(versePages).length, "pages", pages.length);
