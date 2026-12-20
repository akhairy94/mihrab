import Constants from "expo-constants";
import { Platform } from "react-native";

export type UpdateInfo = {
  latest: string;
  current: string;
  url: string;
  apkUrl?: string;
};

export type UpdateCheckResult =
  | { status: "update"; update: UpdateInfo }
  | { status: "upToDate" }
  | { status: "unavailable" };

export function appVersion(): string {
  return Constants.expoConfig?.version ?? "1.0.0";
}

function githubConfig() {
  const extra = Constants.expoConfig?.extra as { githubOwner?: string; githubRepo?: string } | undefined;
  const owner = extra?.githubOwner?.trim();
  const repo = extra?.githubRepo?.trim();
  if (!owner || !repo) return null;
  return { owner, repo };
}

function parseVersion(tag: string): number[] {
  return tag.replace(/^v/i, "").split(".").map((part) => Number(part) || 0);
}

export function isNewerVersion(remote: string, local: string): boolean {
  const a = parseVersion(remote);
  const b = parseVersion(local);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left > right) return true;
    if (left < right) return false;
  }
  return false;
}

type GithubReleaseResponse = {
  tag_name?: string;
  html_url?: string;
  assets?: { name?: string; browser_download_url?: string }[];
};

/** Detailed GitHub Releases check for sideloaded APKs. */
export async function checkGithubUpdateDetailed(): Promise<UpdateCheckResult> {
  if (Platform.OS === "web") return { status: "unavailable" };
  const github = githubConfig();
  if (!github) return { status: "unavailable" };
  const current = appVersion();
  try {
    const response = await fetch(
      `https://api.github.com/repos/${github.owner}/${github.repo}/releases/latest`,
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!response.ok) return { status: "unavailable" };
    const data = (await response.json()) as GithubReleaseResponse;
    const latest = data.tag_name?.replace(/^v/i, "");
    if (!latest || !data.html_url) return { status: "unavailable" };
    if (!isNewerVersion(latest, current)) return { status: "upToDate" };
    const apkAsset =
      Platform.OS === "android"
        ? data.assets?.find(
            (asset) =>
              typeof asset.name === "string" &&
              asset.name.toLowerCase().endsWith(".apk") &&
              typeof asset.browser_download_url === "string",
          )
        : undefined;
    return {
      status: "update",
      update: {
        latest,
        current,
        url: data.html_url,
        apkUrl: apkAsset?.browser_download_url,
      },
    };
  } catch {
    return { status: "unavailable" };
  }
}

/** Optional GitHub Releases check for sideloaded APKs. No-op without extra.githubOwner/Repo. */
export async function checkGithubUpdate(): Promise<UpdateInfo | null> {
  const result = await checkGithubUpdateDetailed();
  return result.status === "update" ? result.update : null;
}
