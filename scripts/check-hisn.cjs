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

const { afterPrayerAdhkar, dailyAdhkar, popupAdhkar } = load("hisn");
const { addDays, dayTimes, prayerPeriod } = load("prayer");
const morning = dailyAdhkar("morning");
const evening = dailyAdhkar("evening");
assert.equal(morning.length, 23);
assert.equal(evening.length, 21);
assert.equal(morning.find((item) => item.id === "morning-83").target, 7);
assert.match(evening.find((item) => item.id === "evening-77").text, /اللَّيْلَةِ/);
assert.match(evening.find((item) => item.id === "evening-78").text, /الْمَصِيرُ/);
assert.match(evening.find((item) => item.id === "evening-90").text, /^أَمْسَيْنَا/);
assert.equal(evening.find((item) => item.id === "evening-97").target, 3);
assert.ok(!morning.some((item) => item.id === "morning-97"));
assert.ok(!evening.some((item) => ["evening-93", "evening-94", "evening-95"].includes(item.id)));
assert.equal(popupAdhkar.length, 100);

for (const key of ["fajr", "dhuhr", "asr", "maghrib", "isha", undefined]) {
  const items = afterPrayerAdhkar(key);
  assert.ok(items.every((item) => item.text.trim() && item.target >= 1));
  assert.equal(items.filter((item) => item.target === 33).length, 3);
  assert.equal(items.some((item) => item.id === "after-72"), key === "fajr" || key === "maghrib");
  assert.equal(items.some((item) => item.id === "after-73"), key === "fajr");
}

const cairo = { latitude: 30.0444, longitude: 31.2357, method: "Egyptian", madhab: "Shafi" };
const day = new Date(2026, 11, 14, 12);
const prayers = dayTimes(cairo, day).prayers;
const yesterday = dayTimes(cairo, addDays(day, -1)).prayers;
const tomorrow = dayTimes(cairo, addDays(day, 1)).prayers;
for (const [index, slot] of prayers.entries()) {
  const prev = prayers[index - 1] ?? yesterday.at(-1);
  const next = prayers[index + 1] ?? tomorrow[0];
  assert.equal(prayerPeriod(cairo, new Date(+slot.at - 1)).current.at.getTime(), +prev.at);
  const period = prayerPeriod(cairo, slot.at);
  assert.equal(period.current.at.getTime(), +slot.at);
  assert.equal(period.next.at.getTime(), +next.at);
}
assert.equal(prayerPeriod(cairo, new Date(2026, 11, 14, 0)).current.key, "isha");
assert.equal(prayerPeriod({ ...cairo, latitude: null }, day), null);
console.log("Hisn al-Muslim checks passed: daily variants, counters, all five prayer boundaries, midnight, and 100 reminders.");
