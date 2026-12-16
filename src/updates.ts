import Constants from "expo-constants";
import { Platform } from "react-native";

export type UpdateInfo = {
  latest: string;
  current: string;
  url: string;
};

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

function isNewer(remote: string, local: string): boolean {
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

/** Optional GitHub Releases check for sideloaded APKs. No-op without extra.githubOwner/Repo. */
export async function checkGithubUpdate(): Promise<UpdateInfo | null> {
  if (Platform.OS === "web") return null;
  const github = githubConfig();
  if (!github) return null;
  const current = appVersion();
  try {
    const response = await fetch(
      `https://api.github.com/repos/${github.owner}/${github.repo}/releases/latest`,
      { headers: { Accept: "application/vnd.github+json" } },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as { tag_name?: string; html_url?: string };
    const latest = data.tag_name?.replace(/^v/i, "");
    if (!latest || !data.html_url || !isNewer(latest, current)) return null;
    return { latest, current, url: data.html_url };
  } catch {
    return null;
  }
}
