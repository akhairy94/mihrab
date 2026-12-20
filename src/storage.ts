import AsyncStorage from "@react-native-async-storage/async-storage";
import { defaultPrayerAlerts, defaultSettings, type AppSettings } from "./types";

const key = "mihrab-settings-v1";

export async function loadSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return defaultSettings;
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaultSettings,
      ...parsed,
      bookmarks: parsed.bookmarks ?? [],
      bookmarkNotes: parsed.bookmarkNotes ?? {},
      khatmah: parsed.khatmah ?? null,
      prayerAlerts: { ...defaultPrayerAlerts, ...(parsed.prayerAlerts ?? {}) },
    };
  } catch {
    return defaultSettings;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(settings));
}
