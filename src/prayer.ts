import {
  CalculationMethod,
  Coordinates,
  Madhab,
  PrayerTimes,
  Qibla,
  SunnahTimes,
} from "adhan";
import type { AppSettings, CalcMethodId, MadhabId, PrayerKey, SessionId } from "./types";

export const prayerNames: Record<PrayerKey, string> = {
  fajr: "الفجر",
  dhuhr: "الظهر",
  asr: "العصر",
  maghrib: "المغرب",
  isha: "العشاء",
};

export const prayerOrder: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export type PrayerSlot = {
  key: PrayerKey;
  name: string;
  at: Date;
};

export type DayTimes = {
  prayers: PrayerSlot[];
  sunrise: Date;
  fajr: Date;
  isha: Date;
};

function parameters(method: CalcMethodId, madhab: MadhabId) {
  const params = CalculationMethod[method]();
  params.madhab = madhab === "Hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  return params;
}

export function hasLocation(settings: AppSettings): boolean {
  return settings.latitude != null && settings.longitude != null;
}

export function dayTimes(settings: AppSettings, date: Date): DayTimes | null {
  if (settings.latitude == null || settings.longitude == null) return null;
  const coordinates = new Coordinates(settings.latitude, settings.longitude);
  const times = new PrayerTimes(coordinates, date, parameters(settings.method, settings.madhab));
  const prayers = prayerOrder.map((key) => ({
    key,
    name: prayerNames[key],
    at: times[key],
  }));
  return { prayers, sunrise: times.sunrise, fajr: times.fajr, isha: times.isha };
}

export type DaySunnah = {
  duha: Date;
  middleOfTheNight: Date;
  lastThirdOfTheNight: Date;
};

export function daySunnahTimes(settings: AppSettings, date: Date): DaySunnah | null {
  if (settings.latitude == null || settings.longitude == null) return null;
  const coordinates = new Coordinates(settings.latitude, settings.longitude);
  const times = new PrayerTimes(coordinates, date, parameters(settings.method, settings.madhab));
  const sunnah = new SunnahTimes(times);
  return {
    duha: new Date(times.sunrise.getTime() + 15 * 60_000),
    middleOfTheNight: sunnah.middleOfTheNight,
    lastThirdOfTheNight: sunnah.lastThirdOfTheNight,
  };
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function nextPrayer(settings: AppSettings, now = new Date()): PrayerSlot | null {
  const today = dayTimes(settings, now);
  const tomorrow = dayTimes(settings, addDays(now, 1));
  if (!today || !tomorrow) return null;
  return (
    [...today.prayers, ...tomorrow.prayers].find((prayer) => prayer.at.getTime() > now.getTime()) ??
    null
  );
}

export function prayerPeriod(settings: AppSettings, now = new Date()) {
  const slots = [-1, 0, 1]
    .flatMap((offset) => dayTimes(settings, addDays(now, offset))?.prayers ?? [])
    .filter((slot) => Number.isFinite(slot.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const end = slots.findIndex((slot) => slot.at > now);
  return end > 0 ? { current: slots[end - 1], next: slots[end] } : null;
}

export function qiblaBearing(settings: AppSettings): number | null {
  if (settings.latitude == null || settings.longitude == null) return null;
  return Qibla(new Coordinates(settings.latitude, settings.longitude));
}

const AFTER_PRAYER_WINDOW_MS = 30 * 60_000;

/** Recommend the most relevant adhkar session for the current prayer period or hour. */
export function recommendedSession(settings: AppSettings, now = new Date()): SessionId {
  const period = prayerPeriod(settings, now);
  if (period) {
    const elapsed = now.getTime() - period.current.at.getTime();
    if (elapsed >= 0 && elapsed < AFTER_PRAYER_WINDOW_MS) return "after";
    switch (period.current.key) {
      case "fajr":
      case "dhuhr":
        return "morning";
      case "asr":
      case "maghrib":
        return "evening";
      case "isha":
        return "sleep";
    }
  }
  const hour = now.getHours();
  if (hour >= 4 && hour < 13) return "morning";
  if (hour >= 13 && hour < 21) return "evening";
  return "sleep";
}
