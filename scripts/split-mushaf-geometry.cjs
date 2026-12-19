const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const CHUNK_SIZE = 50;
const geometry = require("../assets/madinah-geometry.json");
const outDir = join(__dirname, "../assets/mushaf-chunks");

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "outlines.json"), JSON.stringify(geometry.outlines));

const chunkCount = Math.ceil(geometry.pages.length / CHUNK_SIZE);
for (let chunk = 0; chunk < chunkCount; chunk += 1) {
  const start = chunk * CHUNK_SIZE;
  const slice = geometry.pages.slice(start, start + CHUNK_SIZE);
  const name = `chunk-${String(chunk).padStart(2, "0")}.json`;
  writeFileSync(join(outDir, name), JSON.stringify(slice));
}

console.log(`Split ${geometry.pages.length} pages into ${chunkCount} chunks + outlines.json in assets/mushaf-chunks.`);
