const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

function load(name) {
  const file = readFileSync(join(__dirname, `../src/${name}.ts`), "utf8");
  const { outputText } = ts.transpileModule(file, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exportsObject = {};
  runInNewContext(outputText, { exports: exportsObject, require });
  return exportsObject;
}

const { calibratedHeading, distanceToKaabaKm, smoothHeading, turnDelta } = load("compass");
const { qiblaBearing } = load("prayer");
const cairo = qiblaBearing({ latitude: 30.0444, longitude: 31.2357 });
assert.equal(Math.round(cairo), 136);
const cairoDistance = Math.round(distanceToKaabaKm(30.0444, 31.2357));
assert.ok(cairoDistance >= 1270 && cairoDistance <= 1300, `Expected Cairo->Kaaba ~1285 km, got ${cairoDistance}`);
assert.ok(distanceToKaabaKm(21.4225, 39.8262) < 1);
assert.equal(Math.round(turnDelta(cairo, 90)), 46, "facing east from Cairo: turn right");
assert.equal(Math.round(turnDelta(cairo, 180)), -44, "facing south from Cairo: turn left");
assert.equal(turnDelta(0, 359), 1);
assert.equal(turnDelta(359, 0), -1);
assert.equal(calibratedHeading({ trueHeading: 42, magHeading: 36, accuracy: 3 }).heading, 42);
assert.equal(calibratedHeading({ trueHeading: -1, magHeading: 36, accuracy: 2 }).reference, "magnetic");
assert.equal(calibratedHeading({ trueHeading: 42, magHeading: 36, accuracy: 1 }), null);
const nearNorth = smoothHeading({ heading: 350, reference: "true" }, { heading: 10, reference: "true" });
assert.equal(Math.round(nearNorth.heading), 1, "interpolate past north, not through south");
console.log("Compass checks passed: Cairo bearing, turn direction, north reference, calibration, and wraparound.");
