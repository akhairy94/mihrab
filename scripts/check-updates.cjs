const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

function loadUpdates({ version, owner, repo, os, mockFetch }) {
  const source = readFileSync(join(__dirname, "../src/updates.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  });
  const stubs = {
    "expo-constants": {
      __esModule: true,
      default: { expoConfig: { version, extra: { githubOwner: owner, githubRepo: repo } } },
    },
    "react-native": { Platform: { OS: os } },
  };
  const exports = {};
  runInNewContext(outputText, {
    exports,
    require: (id) => stubs[id],
    fetch: mockFetch,
  });
  return exports;
}

async function main() {
  const apkRelease = {
    ok: true,
    json: async () => ({
      tag_name: "v1.9.0",
      html_url: "https://github.com/akhairy94/mihrab/releases/tag/v1.9.0",
      assets: [
        { name: "checksums.txt", browser_download_url: "https://example.com/checksums.txt" },
        { name: "mihrab-1.9.0.apk", browser_download_url: "https://example.com/mihrab-1.9.0.apk" },
      ],
    }),
  };

  const android = loadUpdates({
    version: "1.8.0",
    owner: "akhairy94",
    repo: "mihrab",
    os: "android",
    mockFetch: async (url) => {
      assert.equal(url, "https://api.github.com/repos/akhairy94/mihrab/releases/latest");
      return apkRelease;
    },
  });
  assert.equal(android.isNewerVersion("1.9.0", "1.8.0"), true);
  assert.equal(android.isNewerVersion("v1.8.0", "1.8.0"), false);
  assert.equal(android.isNewerVersion("1.7.9", "1.8.0"), false);
  const found = await android.checkGithubUpdateDetailed();
  assert.equal(found.status, "update");
  assert.equal(found.update.latest, "1.9.0");
  assert.equal(found.update.apkUrl, "https://example.com/mihrab-1.9.0.apk");

  const upToDate = loadUpdates({
    version: "1.9.0",
    owner: "akhairy94",
    repo: "mihrab",
    os: "android",
    mockFetch: async () => apkRelease,
  });
  assert.equal((await upToDate.checkGithubUpdateDetailed()).status, "upToDate");
  assert.equal(await upToDate.checkGithubUpdate(), null);

  const ios = loadUpdates({
    version: "1.8.0",
    owner: "akhairy94",
    repo: "mihrab",
    os: "ios",
    mockFetch: async () => apkRelease,
  });
  const iosFound = await ios.checkGithubUpdate();
  assert.equal(iosFound.apkUrl, undefined);
  assert.equal(iosFound.url, "https://github.com/akhairy94/mihrab/releases/tag/v1.9.0");

  const missingConfig = loadUpdates({
    version: "1.8.0",
    owner: "",
    repo: "",
    os: "android",
    mockFetch: async () => {
      throw new Error("should not fetch without repo config");
    },
  });
  assert.equal((await missingConfig.checkGithubUpdateDetailed()).status, "unavailable");

  const offline = loadUpdates({
    version: "1.8.0",
    owner: "akhairy94",
    repo: "mihrab",
    os: "android",
    mockFetch: async () => {
      throw new Error("network down");
    },
  });
  assert.equal((await offline.checkGithubUpdateDetailed()).status, "unavailable");

  const appConfig = require("../app.json");
  assert.equal(appConfig.expo.extra.githubOwner, "akhairy94");
  assert.equal(appConfig.expo.extra.githubRepo, "mihrab");

  console.log("Update checker tests passed: config, semver compare, Android APK asset, iOS fallback, up-to-date, and offline handling.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
