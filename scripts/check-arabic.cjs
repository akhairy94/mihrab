const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

function load(name) {
  const source = readFileSync(join(__dirname, `../src/${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require, Date });
  return exports;
}

const { normalizeArabic, toWesternDigits } = load("arabic");
const { dayTimes, recommendedSession } = load("prayer");

assert.equal(toWesternDigits("١٤٢"), "142");
assert.equal(toWesternDigits("۰۹۸"), "098");
assert.equal(toWesternDigits("صفحة ٦٠٤"), "صفحة 604");

assert.equal(normalizeArabic("الأعراف"), normalizeArabic("الاعراف"));
assert.equal(normalizeArabic("آل عمران"), normalizeArabic("ال عمران"));
assert.equal(normalizeArabic("مكة المكرمة"), normalizeArabic("مكه المكرمه"));
assert.equal(normalizeArabic("سُورَةُ الْفَاتِحَةِ"), normalizeArabic("سوره الفاتحه"));
assert.equal(normalizeArabic("عمّان"), normalizeArabic("عمان"));
assert.equal(normalizeArabic("١١٤"), "114");

const cairo = { latitude: 30.0444, longitude: 31.2357, method: "Egyptian", madhab: "Shafi" };
const day = new Date(2026, 11, 14, 12);
const times = dayTimes(cairo, day);
const fajr = times.prayers.find((p) => p.key === "fajr").at;
const asr = times.prayers.find((p) => p.key === "asr").at;
const isha = times.prayers.find((p) => p.key === "isha").at;

assert.equal(recommendedSession(cairo, new Date(fajr.getTime() + 10 * 60_000)), "after");
assert.equal(recommendedSession(cairo, new Date(fajr.getTime() + 60 * 60_000)), "morning");
assert.equal(recommendedSession(cairo, new Date(asr.getTime() + 45 * 60_000)), "evening");
assert.equal(recommendedSession(cairo, new Date(isha.getTime() + 60 * 60_000)), "sleep");

const noLocation = { latitude: null, longitude: null, method: "Egyptian", madhab: "Shafi" };
assert.equal(recommendedSession(noLocation, new Date(2026, 11, 14, 7, 0)), "morning");
assert.equal(recommendedSession(noLocation, new Date(2026, 11, 14, 17, 0)), "evening");
assert.equal(recommendedSession(noLocation, new Date(2026, 11, 14, 22, 30)), "sleep");

const quranSource = readFileSync(join(__dirname, "../src/quran.ts"), "utf8");
const quranJs = ts.transpileModule(quranSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const quranExports = {};
runInNewContext(quranJs, {
  exports: quranExports,
  require: (id) => (id === "./arabic" ? { normalizeArabic, toWesternDigits } : require(id.startsWith("..") ? join(__dirname, id) : id)),
});
const kursiHits = quranExports.searchQuranPages("الحي القيوم");
assert.ok(kursiHits.some((hit) => hit.page === 42), "Ayat al-Kursi should match page 42");
assert.equal(quranExports.searchQuranPages("ا").length, 0, "1-char queries should return empty");

console.log("Arabic normalization, Quran search, and time-aware adhkar session checks passed.");
