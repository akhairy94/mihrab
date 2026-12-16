import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationVisibility } from "expo-notifications";
import { Platform } from "react-native";
import { popupAdhkar } from "./hisn";
import { addDays, dayTimes, prayerNames, type PrayerSlot } from "./prayer";
import type { AppSettings } from "./types";

const prepareChannel = "worship-prepare-v1";
// Silent channel: Android plays the full recording via AdhanPlayerService.
const adhanChannel = "worship-adhan-v2";
const prepareSound = "mihrab_preparation.wav";
const dhikrChannel = "dhikr-reminders";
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
}

async function hasPermission(request: boolean) {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !request || !current.canAskAgain) return current.granted;
  requestedThisSession = true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

function dhikrContent(rotation: "scheduled" | "test") {
  return {
    title: dhikrTitle,
    body: Platform.OS === "android" ? popupPhrases[0] : dhikrBody,
    data: Platform.OS === "android"
      ? { kind: "dhikr-reminder", rotation, phrases: popupPhrases }
      : { kind: "dhikr-reminder" },
    sound: "default" as const,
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

export async function testDhikr(): Promise<string> {
  if (Platform.OS === "web") return "الإشعار التجريبي متاح بعد تثبيت التطبيق على الهاتف.";
  try {
    await ensureChannels();
    if (!await hasPermission(true)) return "اسمح بإشعارات محراب من إعدادات الهاتف ثم أعد التجربة.";
    if (Platform.OS === "android") {
      const channel = await Notifications.getNotificationChannelAsync(dhikrChannel);
      if (channel && channel.importance < AndroidImportance.HIGH) {
        return "فعّل «الظهور على الشاشة» لفئة «تذكير بالذكر» من إعدادات إشعارات محراب.";
      }
    }
    await Notifications.scheduleNotificationAsync({
      content: dhikrContent("test"),
      trigger: Platform.OS === "android" ? { channelId: dhikrChannel } : null,
    });
    return "أُرسل إشعار تجريبي.";
  } catch {
    return "تعذّر إرسال الإشعار التجريبي.";
  }
}

function prayerRequest(prayer: PrayerSlot, kind: "prepare" | "adhan", timing: string): Request & { identifier: string } {
  const prepare = kind === "prepare";
  const date = new Date(prayer.at.getTime() - (prepare ? 300_000 : 0));
  return {
    identifier: `mihrab-prayer-${kind}-${prayer.key}-${date.getTime()}-audio-v2${timing}`,
    content: {
      title: `${prepare ? "الاستعداد لصلاة" : "أذان"} ${prayerNames[prayer.key]}`,
      body: prepare ? "الأذان بعد ٥ دقائق" : "حي على الصلاة",
      data: { kind, prayer: prayer.key },
      // Android adhan audio is owned by AdhanPlayerService (full length, non-interruptible).
      sound: prepare ? prepareSound : Platform.OS === "android" ? false : "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      channelId: prepare ? prepareChannel : adhanChannel,
      delivery: "alarmClock",
    },
  };
}

async function reconcile(settings: AppSettings) {
  if (Platform.OS === "web") return 0;
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const desired = new Map<string, Request>();
  const hasPrayer = settings.latitude != null && settings.longitude != null && (settings.notifyPrepare || settings.notifyAdhan);

  if (hasPrayer || settings.notifyDhikr) {
    await ensureChannels(); // Android requires a channel before the permission prompt.
  }
  if ((hasPrayer || settings.notifyDhikr) && await hasPermission(!requestedThisSession)) {
    // Permission changes must replace prayer alarms as well as the dhikr timer.
    // Otherwise an existing identifier would retain its previous inexact alarm.
    const timing = Platform.OS === "android"
      ? await hasExactAlarmAccess() ? "-exact" : "-approximate"
      : "";
    if (settings.notifyDhikr) {
      const rotationRevision = Platform.OS === "android" ? "-rotation-v2" : "";
      const identifier = `mihrab-dhikr-${settings.intervalMinutes}${timing}${rotationRevision}`;
      desired.set(identifier, {
        identifier,
        content: dhikrContent("scheduled"),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          channelId: dhikrChannel,
          seconds: settings.intervalMinutes * 60,
          repeats: true,
        },
      });
    }

    const now = new Date();
    if (hasPrayer) {
      for (const offset of [0, 1]) {
        const times = dayTimes(settings, addDays(now, offset));
        if (!times) continue;
        for (const prayer of times.prayers) {
          for (const kind of ["prepare", "adhan"] as const) {
            if (kind === "prepare" ? !settings.notifyPrepare : !settings.notifyAdhan) continue;
            if (prayer.at.getTime() - (kind === "prepare" ? 300_000 : 0) <= now.getTime() + 5000) continue;
            const request = prayerRequest(prayer, kind, timing);
            desired.set(request.identifier, request);
          }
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
