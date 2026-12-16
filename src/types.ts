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
export type SessionId = "morning" | "evening" | "after" | "sleep";

export type AppSettings = {
  method: CalcMethodId;
  madhab: MadhabId;
  notifyPrepare: boolean;
  notifyAdhan: boolean;
  notifyDhikr: boolean;
  intervalMinutes: IntervalMinutes;
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
  lastPage: number;
  bookmarks: number[];
};

export const defaultSettings: AppSettings = {
  method: "Egyptian",
  madhab: "Shafi",
  notifyPrepare: true,
  notifyAdhan: true,
  notifyDhikr: true,
  intervalMinutes: 10,
  latitude: null,
  longitude: null,
  locationLabel: null,
  lastPage: 1,
  bookmarks: [],
};

export type City = {
  label: string;
  latitude: number;
  longitude: number;
};

export const cities: City[] = [
  { label: "القاهرة", latitude: 30.0444, longitude: 31.2357 },
  { label: "مكة المكرمة", latitude: 21.3891, longitude: 39.8579 },
  { label: "المدينة المنورة", latitude: 24.5247, longitude: 39.5692 },
  { label: "القدس", latitude: 31.7683, longitude: 35.2137 },
  { label: "عمّان", latitude: 31.9539, longitude: 35.9106 },
  { label: "دمشق", latitude: 33.5138, longitude: 36.2765 },
  { label: "بيروت", latitude: 33.8938, longitude: 35.5018 },
  { label: "دبي", latitude: 25.2048, longitude: 55.2708 },
  { label: "الرياض", latitude: 24.7136, longitude: 46.6753 },
  { label: "إسطنبول", latitude: 41.0082, longitude: 28.9784 },
];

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
