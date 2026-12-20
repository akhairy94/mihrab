export type PrayerKey = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

export type CalcMethodId =
  | "Egyptian"
  | "MuslimWorldLeague"
  | "UmmAlQura"
  | "NorthAmerica"
  | "Karachi"
  | "Dubai"
  | "Qatar"
  | "Kuwait"
  | "MoonsightingCommittee"
  | "Singapore"
  | "Turkey";

export type MadhabId = "Shafi" | "Hanafi";
export type IntervalMinutes = 10 | 30 | 60;
export type PrepareLeadMinutes = 5 | 10 | 15 | 30;
export type HijriOffset = -2 | -1 | 0 | 1 | 2;
export type SessionId = "morning" | "evening" | "after" | "sleep";
export type FontScaleId = "sm" | "md" | "lg";
export type ThemeMode = "system" | "light" | "dark";
export type MushafTheme = "paper" | "sepia" | "night";
export type MushafWeight = "normal" | "medium" | "bold";

export type BookmarkTag = "reading" | "hifz" | "reflect";

export type BookmarkMeta = {
  tag: BookmarkTag;
  note?: string;
};

export type KhatmahState = {
  days: number;
  startPage: number;
  startedAt: string; // YYYY-MM-DD
};

export type PrayerAlertMap = Record<PrayerKey, boolean>;

export const defaultPrayerAlerts: PrayerAlertMap = {
  fajr: true,
  dhuhr: true,
  asr: true,
  maghrib: true,
  isha: true,
};

export type AppSettings = {
  method: CalcMethodId;
  madhab: MadhabId;
  notifyPrepare: boolean;
  prepareMinutes: PrepareLeadMinutes;
  notifyAdhan: boolean;
  notifyDhikr: boolean;
  speakDhikr: boolean;
  notifyDailyAdhkar: boolean;
  prayerAlerts: PrayerAlertMap;
  hijriOffset: HijriOffset;
  intervalMinutes: IntervalMinutes;
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
  lastPage: number;
  bookmarks: number[];
  bookmarkNotes: Record<string, BookmarkMeta>;
  khatmah: KhatmahState | null;
  adhkarFontSize: FontScaleId;
  themeMode: ThemeMode;
  mushafTheme: MushafTheme;
  mushafWeight: MushafWeight;
};

export const defaultSettings: AppSettings = {
  method: "Egyptian",
  madhab: "Shafi",
  notifyPrepare: true,
  prepareMinutes: 5,
  notifyAdhan: true,
  notifyDhikr: true,
  speakDhikr: false,
  notifyDailyAdhkar: false,
  prayerAlerts: { ...defaultPrayerAlerts },
  hijriOffset: 0,
  intervalMinutes: 10,
  latitude: null,
  longitude: null,
  locationLabel: null,
  lastPage: 1,
  bookmarks: [],
  bookmarkNotes: {},
  khatmah: null,
  adhkarFontSize: "md",
  themeMode: "system",
  mushafTheme: "paper",
  mushafWeight: "medium",
};

export type City = {
  label: string;
  latitude: number;
  longitude: number;
};

export { cities } from "./cities";

export const methodLabels: { id: CalcMethodId; label: string }[] = [
  { id: "Egyptian", label: "الهيئة المصرية" },
  { id: "MuslimWorldLeague", label: "رابطة العالم الإسلامي" },
  { id: "UmmAlQura", label: "أم القرى" },
  { id: "Karachi", label: "كراتشي" },
  { id: "NorthAmerica", label: "أمريكا الشمالية" },
  { id: "Dubai", label: "دبي" },
  { id: "Qatar", label: "قطر" },
  { id: "Kuwait", label: "الكويت" },
  { id: "MoonsightingCommittee", label: "لجنة رؤية الهلال" },
  { id: "Singapore", label: "سنغافورة" },
  { id: "Turkey", label: "تركيا" },
];
