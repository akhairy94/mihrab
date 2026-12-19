const assert = require("node:assert/strict");
const { pages: text } = require("../assets/madinah-pages.json");
const { pages: shapes, outlines } = require("../assets/madinah-geometry.json");

assert.equal(text.length, 604);
assert.equal(shapes.length, text.length);
let regularLines = 0;
let justifiedLines = 0;

for (const [page, lines] of text.entries()) {
  const geometry = shapes[page];
  assert.equal(geometry.length, 15);
  const width = (shaped) => shaped[2] - shaped[0];
  const column = Math.max(...geometry.map((line, i) => lines[i].kind === "ayah" ? width(line) : 0));
  assert.ok(column > 0);

  for (const [index, line] of lines.entries()) {
    const shaped = geometry[index];
    assert.equal(Boolean(shaped), Boolean(line.text), `Missing or extra row on ${page + 1}:${index + 1}`);
    if (!shaped) continue;

    const [left, bottom, right, top, glyphs] = shaped;
    assert.ok(left < right && bottom < top);
    assert.ok(glyphs.length > 0 && glyphs.length % 3 === 0);
    for (let i = 0; i < glyphs.length; i += 3) {
      assert.ok(outlines[glyphs[i]] && Number.isInteger(glyphs[i + 1]) && Number.isInteger(glyphs[i + 2]));
    }

    const next = index < 14 ? lines[index + 1] : text[page + 1]?.[0];
    const shortEnding = (!next || next.kind === "surah" || next.kind === "empty") && width(shaped) < column * 0.73;
    if (line.kind !== "ayah" || page < 2 || shortEnding) continue;

    regularLines++;
    // At 393 px wide, 98% of the column leaves under 4 px on either side.
    const aligned = width(shaped) >= column * 0.98;
    if (aligned) justifiedLines++;
    if ([3, 5, 6].includes(page + 1)) assert.ok(aligned, `Uneven margin on ${page + 1}:${index + 1}`);
  }
}

assert.ok(justifiedLines / regularLines >= 0.99);
const chunkOutlines = require("../assets/mushaf-chunks/outlines.json");
assert.equal(Object.keys(chunkOutlines).length, Object.keys(outlines).length);
let chunkedPages = 0;
for (let c = 0; c < 13; c += 1) {
  chunkedPages += require(`../assets/mushaf-chunks/chunk-${String(c).padStart(2, "0")}.json`).length;
}
assert.equal(chunkedPages, 604);
console.log(`Mushaf checks passed: 604 pages, ${justifiedLines}/${regularLines} regular lines fill at least 98% of the text column, 13 chunks verified.`);
