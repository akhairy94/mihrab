import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationVisibility } from "expo-notifications";
import { Platform } from "react-native";
import { arabicNumber } from "./format";
import { popupAdhkar } from "./hisn";
import { addDays, dayTimes, prayerNames, type PrayerSlot } from "./prayer";
import type { AppSettings, PrayerKey } from "./types";

const prepareChannel = "worship-prepare-v1";
// Silent channel: Android plays the full recording via AdhanPlayerService.
const adhanChannel = "worship-adhan-v2";
const prepareSound = "mihrab_preparation.wav";
const dhikrChannel = "dhikr-reminders";
const dhikrSpokenChannel = "dhikr-reminders-spoken-v1";
const dhikrTitle = "تذكير بالذكر";
const dhikrBody = "سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ";
const popupPhrases = popupAdhkar.map(({ text, occasion }) => `${occasion}\n${text}`);
let requestedThisSession = false;

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(prepareChannel, {
    name: "الاستعداد للصلاة",
    sound: prepareSound,
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
  await Notifications.setNotificationChannelAsync(adhanChannel, {
    name: "الأذان — الشيخ علي الملا",
    sound: null,
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(dhikrChannel, {
    name: "تذكير بالذكر",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 180],
    sound: "default",
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(dhikrSpokenChannel, {
    name: "تذكير بالذكر (مسموع)",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 120],
    sound: null,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
}

async function hasPermission(request: boolean) {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !request || !current.canAskAgain) return current.granted;
  requestedThisSession = true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

function iosDhikrPhrase(): string {
  if (popupPhrases.length === 0) return dhikrBody;
  const slot = Math.floor(Date.now() / (60 * 60_000));
  return popupPhrases[slot % popupPhrases.length];
}

function dhikrContent(rotation: "scheduled" | "test", speak = false) {
  return {
    title: dhikrTitle,
    body: Platform.OS === "android" ? popupPhrases[0] : iosDhikrPhrase(),
    data: Platform.OS === "android"
      ? { kind: "dhikr-reminder", rotation, phrases: popupPhrases, speak }
      : { kind: "dhikr-reminder" },
    sound: speak && Platform.OS === "android" ? (false as const) : ("default" as const),
    priority: Notifications.AndroidNotificationPriority.HIGH,
  };
}

type Request = Parameters<typeof Notifications.scheduleNotificationAsync>[0];

export type DhikrDeliveryStatus = "web" | "blocked" | "quiet" | "approximate" | "available";

async function hasExactAlarmAccess() {
  return (await Notifications.getExactAlarmPermissionsAsync().catch(() => null))?.granted === true;
}

export async function isExactTimingAvailable(): Promise<boolean | null> {
  return Platform.OS === "android" ? hasExactAlarmAccess() : null;
}

export async function getDhikrDeliveryStatus(): Promise<DhikrDeliveryStatus> {
  if (Platform.OS === "web") return "web";
  if (!await hasPermission(false)) return "blocked";
  if (Platform.OS !== "android") return "available";
  const channel = await Notifications.getNotificationChannelAsync(dhikrChannel);
  if (channel && channel.importance < AndroidImportance.HIGH) return "quiet";
  return await hasExactAlarmAccess() ? "available" : "approximate";
}

export async function requestDhikrExactTiming(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
}

export async function testDhikr(speak = false): Promise<string> {
  if (Platform.OS === "web") return "الإشعار التجريبي متاح بعد تثبيت التطبيق على الهاتف.";
  try {
    await ensureChannels();
    if (!await hasPermission(true)) return "اسمح بإشعارات محراب من إعدادات الهاتف ثم أعد التجربة.";
    const channelId = speak ? dhikrSpokenChannel : dhikrChannel;
    if (Platform.OS === "android") {
      const channel = await Notifications.getNotificationChannelAsync(channelId);
      if (channel && channel.importance < AndroidImportance.HIGH) {
        return "فعّل «الظهور على الشاشة» لفئة «تذكير بالذكر» من إعدادات إشعارات محراب.";
      }
    }
    await Notifications.scheduleNotificationAsync({
      content: dhikrContent("test", speak),
      trigger: Platform.OS === "android" ? { channelId } : null,
    });
    return speak ? "أُرسل إشعار ذكر مسموع تجريبي." : "أُرسل إشعار تجريبي.";
  } catch {
    return "تعذّر إرسال الإشعار التجريبي.";
  }
}

export async function testAdhan(): Promise<string> {
  if (Platform.OS === "web") return "تجربة الأذان متاحة بعد تثبيت التطبيق على الهاتف.";
  try {
    await ensureChannels();
    if (!await hasPermission(true)) return "اسمح بإشعارات محراب من إعدادات الهاتف ثم أعد التجربة.";
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "تجربة الأذان",
        body: "حي على الصلاة",
        data: { kind: "adhan", test: true },
        sound: Platform.OS === "android" ? false : "default",
      },
      trigger: Platform.OS === "android" ? { channelId: adhanChannel } : null,
    });
    return Platform.OS === "android"
      ? "بدأ تشغيل الأذان. اضغط على إشعار الأذان لإيقافه."
      : "أُرسل تنبيه أذان تجريبي.";
  } catch {
    return "تعذّر تشغيل الأذان التجريبي.";
  }
}

function prayerRequest(
  prayer: PrayerSlot,
  kind: "prepare" | "adhan",
  timing: string,
  prepareMinutes: number,
): Request & { identifier: string } {
  const prepare = kind === "prepare";
  const leadMs = prepare ? prepareMinutes * 60_000 : 0;
  const date = new Date(prayer.at.getTime() - leadMs);
  const minuteUnit = prepareMinutes <= 10 ? "دقائق" : "دقيقة";
  return {
    identifier: `mihrab-prayer-${kind}-${prayer.key}-${date.getTime()}-audio-v2${timing}`,
    content: {
      title: `${prepare ? "الاستعداد لصلاة" : "أذان"} ${prayerNames[prayer.key]}`,
      body: prepare ? `الأذان بعد ${arabicNumber(prepareMinutes)} ${minuteUnit}` : "حي على الصلاة",
      data: { kind, prayer: prayer.key },
      // Android adhan audio is owned by AdhanPlayerService (full length, non-interruptible).
      // iOS caps notification sounds at 30s, so it uses the bundled preparation clip when not Android.
      sound: prepare ? prepareSound : Platform.OS === "android" ? false : prepareSound,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      channelId: prepare ? prepareChannel : adhanChannel,
      delivery: "alarmClock",
    },
  };
}

function dailyAdhkarRequest(
  session: "morning" | "evening",
  at: Date,
  timing: string,
): Request & { identifier: string } {
  const isMorning = session === "morning";
  return {
    identifier: `mihrab-daily-${session}-${at.getTime()}${timing}`,
    content: {
      title: isMorning ? "أذكار الصباح" : "أذكار المساء",
      body: isMorning ? "ابدأ يومك بذكر الله" : "حصّن مساءك بذكر الله",
      data: { kind: "daily-adhkar", session },
      sound: "default",
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId: dhikrChannel,
    },
  };
}

async function reconcile(settings: AppSettings) {
  if (Platform.OS === "web") return 0;
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const desired = new Map<string, Request>();
  const hasCoordinates = settings.latitude != null && settings.longitude != null;
  const hasPrayer = hasCoordinates && (settings.notifyPrepare || settings.notifyAdhan);
  const hasDailyAdhkar = hasCoordinates && !!settings.notifyDailyAdhkar;
  const prepareMinutes = settings.prepareMinutes ?? 5;
  const isPrayerEnabled = (key: PrayerKey) => settings.prayerAlerts?.[key] ?? true;

  if (hasPrayer || settings.notifyDhikr || hasDailyAdhkar) {
    await ensureChannels(); // Android requires a channel before the permission prompt.
  }
  if ((hasPrayer || settings.notifyDhikr || hasDailyAdhkar) && await hasPermission(!requestedThisSession)) {
    // Permission changes must replace prayer alarms as well as the dhikr timer.
    // Otherwise an existing identifier would retain its previous inexact alarm.
    const timing = Platform.OS === "android"
      ? await hasExactAlarmAccess() ? "-exact" : "-approximate"
      : "";
    if (settings.notifyDhikr) {
      const speak = !!settings.speakDhikr;
      const channelId = speak ? dhikrSpokenChannel : dhikrChannel;
      const speakSuffix = Platform.OS === "android" && speak ? "-spoken" : "";
      const rotationRevision = Platform.OS === "android" ? "-rotation-v2" : "";
      const identifier = `mihrab-dhikr-${settings.intervalMinutes}${timing}${rotationRevision}${speakSuffix}`;
      desired.set(identifier, {
        identifier,
        content: dhikrContent("scheduled", speak),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          channelId,
          seconds: settings.intervalMinutes * 60,
          repeats: true,
        },
      });
    }

    const now = new Date();
    if (hasPrayer) {
      // Android supports up to 500 alarms (14 days = <= 140); iOS caps pending local notifications at 64 (5 days = <= 50).
      const horizonDays = Platform.OS === "ios" ? 5 : 14;
      for (let offset = 0; offset < horizonDays; offset += 1) {
        const times = dayTimes(settings, addDays(now, offset));
        if (!times) continue;
        for (const prayer of times.prayers) {
          if (!isPrayerEnabled(prayer.key)) continue;
          for (const kind of ["prepare", "adhan"] as const) {
            if (kind === "prepare" ? !settings.notifyPrepare : !settings.notifyAdhan) continue;
            const leadMs = kind === "prepare" ? prepareMinutes * 60_000 : 0;
            if (prayer.at.getTime() - leadMs <= now.getTime() + 5000) continue;
            const request = prayerRequest(prayer, kind, timing, prepareMinutes);
            desired.set(request.identifier, request);
          }
        }
      }
    }

    if (hasDailyAdhkar) {
      const adhkarHorizon = Platform.OS === "ios" ? 4 : 14;
      for (let offset = 0; offset < adhkarHorizon; offset += 1) {
        const times = dayTimes(settings, addDays(now, offset));
        if (!times) continue;
        const fajr = times.prayers.find((p) => p.key === "fajr");
        const asr = times.prayers.find((p) => p.key === "asr");
        const candidates: ["morning" | "evening", Date | undefined][] = [
          ["morning", fajr ? new Date(fajr.at.getTime() + 20 * 60_000) : undefined],
          ["evening", asr ? new Date(asr.at.getTime() + 20 * 60_000) : undefined],
        ];
        for (const [session, at] of candidates) {
          if (!at || at.getTime() <= now.getTime() + 5000) continue;
          const request = dailyAdhkarRequest(session, at, timing);
          desired.set(request.identifier, request);
        }
      }
    }
  }

  const existing = new Set(pending.map(({ identifier }) => identifier));
  // Remove obsolete schedules, including the prayer-linked reminders from earlier APKs.
  await Promise.allSettled(pending.filter(({ identifier, content }) =>
    !desired.has(identifier) && (
      identifier.startsWith("mihrab-") ||
      ["dhikr", "prepare", "adhan"].includes(String(content.data?.kind))
    ),
  ).map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)));

  const results = await Promise.allSettled([...desired].map(([identifier, request]) =>
    existing.has(identifier) ? Promise.resolve(identifier) : Notifications.scheduleNotificationAsync(request),
  ));
  return results.filter((result) => result.status === "fulfilled").length;
}

let reconciliation = Promise.resolve(0);

export function rescheduleAll(settings: AppSettings): Promise<number> {
  // Foreground, settings changes, and permission prompts can overlap.
  reconciliation = reconciliation.catch(() => 0).then(() => reconcile(settings));
  return reconciliation;
}
