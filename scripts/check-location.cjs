// Check the Android location decision paths with SDK APIs stubbed.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

const source = readFileSync(join(__dirname, "../src/deviceLocation.ts"), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const coords = { latitude: 30, longitude: 31 };
const position = (age = 0, horizontalAccuracy = 1500) => ({
  coordinates: coords, timestamp: Date.now() - age, horizontalAccuracy,
});
let permission = true;
let services = true;
let cache;
let queued = [];
const profiles = [];
const stubs = {
  "expo-location": {
    reverseGeocodeAsync: async () => { throw Error("offline"); },
    getLastKnownPositionAsync: async () => cache,
  },
  "expo-location/next": {
    Location: {
      requestForegroundPermissions: async () => ({ granted: permission }),
      hasLocationServicesEnabled: async () => services,
      getPosition: async (options) => { profiles.push(options.profile); return queued.shift() ?? null; },
    },
    LocationProfile: { OTHER_NAVIGATION: "navigation", LOW_POWER: "network" },
  },
  "react-native": { Platform: { OS: "android" } },
};
const exportsObject = {};
runInNewContext(outputText, { exports: exportsObject, require: (id) => stubs[id], setTimeout, clearTimeout });

async function main() {
  const { locateDevice } = exportsObject;
  permission = false;
  assert.match((await locateDevice()).message, /إذن الموقع/);
  permission = true;
  services = false;
  assert.match((await locateDevice()).message, /خدمة الموقع مقفلة/);
  services = true;
  assert.equal(profiles.length, 0);

  queued = [position()];
  let result = await locateDevice();
  assert.equal(result.fix.coordinates, coords);
  assert.equal(result.fix.label, "موقعي", "an offline geocoder must not prevent use of coordinates");
  assert.deepEqual(profiles.splice(0), ["navigation"]);

  queued = [position(3600000), position(0, 4000)];
  assert.equal((await locateDevice()).fix.coordinates, coords);
  assert.deepEqual(profiles.splice(0), ["navigation", "network"]);

  queued = [null, position(0, 20000)];
  cache = { coords, timestamp: Date.now() - 180000 };
  result = await locateDevice();
  assert.equal(result.fix.coordinates, coords);
  assert.match(result.message, /بآخر موقع حديث/);

  cache = null;
  assert.equal((await locateDevice()).fix, undefined, "no estimate is saved when providers return nothing");
  console.log("Location decision paths passed: permission, disabled services, fresh fix, network fallback, recent cache and unavailable fix.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
