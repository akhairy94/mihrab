// Exercise the scheduling logic without a connected device.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

const pending = new Map([
  ["legacy-after-salah", { identifier: "legacy-after-salah", content: { data: { kind: "dhikr", session: "after" } } }],
  ["mihrab-dhikr-10", { identifier: "mihrab-dhikr-10", content: { data: { kind: "dhikr-reminder" } } }],
  ["mihrab-dhikr-10-approximate-rotation-v1", { identifier: "mihrab-dhikr-10-approximate-rotation-v1", content: { data: { kind: "dhikr-reminder" } } }],
  ["mihrab-prayer-adhan-fajr-123", { identifier: "mihrab-prayer-adhan-fajr-123", content: { data: { kind: "adhan" } } }],
]);
const scheduled = [];
const channels = new Map();
let notificationsGranted = true;
let exactAlarmGranted = false;
const notifications = {
  AndroidImportance: { HIGH: 6 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  AndroidNotificationPriority: { HIGH: "high" },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: "timeInterval", DATE: "date" },
  setNotificationHandler() {},
  getPermissionsAsync: async () => ({ granted: notificationsGranted }),
  getExactAlarmPermissionsAsync: async () => ({ granted: exactAlarmGranted }),
  requestExactAlarmPermissionsAsync: async () => ({ granted: (exactAlarmGranted = true) }),
  setNotificationChannelAsync: async (id, channel) => {
    if (!channels.has(id)) channels.set(id, channel);
  },
  getNotificationChannelAsync: async (id) => channels.get(id),
  getAllScheduledNotificationsAsync: async () => [...pending.values()],
  cancelScheduledNotificationAsync: async (id) => pending.delete(id),
  scheduleNotificationAsync: async (request) => {
    scheduled.push(request);
    if (request.identifier) pending.set(request.identifier, request);
    return request.identifier ?? "test";
  },
};

function compile(name) {
  const source = readFileSync(join(__dirname, `../src/${name}.ts`), "utf8");
  return ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
}

const popups = require("../assets/hisn-popups.json");
const stubs = {
  "expo-notifications": notifications,
  "react-native": { Platform: { OS: "android" } },
  "./format": { arabicNumber: (value) => String(value).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]) },
  "./hisn": { popupAdhkar: popups },
  "./prayer": {
    addDays: (date, offset) => new Date(date.getTime() + offset * 86400000),
    dayTimes: (_settings, date) => ({
      prayers: [
        { key: "fajr", at: new Date(date.getTime() + 3600000) },
      ],
    }),
    prayerNames: { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء" },
  },
};
const exportsObject = {};
runInNewContext(compile("notify"), { exports: exportsObject, require: (id) => stubs[id] });

async function main() {
  const { getDhikrDeliveryStatus, requestDhikrExactTiming, rescheduleAll, testDhikr } = exportsObject;
  const noLocation = { notifyDhikr: true, intervalMinutes: 10, latitude: null, longitude: null };
  assert.equal(await rescheduleAll(noLocation), 1);
  assert.deepEqual([...pending.keys()], ["mihrab-dhikr-10-approximate-rotation-v2"]);
  const { trigger, content } = pending.get("mihrab-dhikr-10-approximate-rotation-v2");
  assert.equal(trigger.seconds, 600);
  assert.equal(trigger.repeats, true);
  assert.equal(trigger.channelId, "dhikr-reminders");
  assert.equal(content.data.session, undefined);
  assert.equal(content.data.rotation, "scheduled");
  assert.deepEqual(Array.from(content.data.phrases), popups.map(({ text, occasion }) => `${occasion}\n${text}`));
  assert.equal(new Set(popups.map(({ text }) => text)).size, 100);
  assert.equal(channels.get("dhikr-reminders").importance, 6);
  assert.equal(await getDhikrDeliveryStatus(), "approximate");

  await Promise.all([rescheduleAll(noLocation), rescheduleAll(noLocation)]);
  assert.equal(scheduled.length, 1, "foreground refresh must not restart the timer");
  assert.equal(await requestDhikrExactTiming(), true);
  assert.equal(await getDhikrDeliveryStatus(), "available");
  await Promise.all([rescheduleAll(noLocation), rescheduleAll(noLocation)]);
  assert.deepEqual([...pending.keys()], ["mihrab-dhikr-10-exact-rotation-v2"]);
  assert.equal(scheduled.length, 2, "permission grant must replace the inexact timer once");

  channels.set("dhikr-reminders", { importance: 3 });
  assert.equal(await getDhikrDeliveryStatus(), "quiet");
  assert.match(await testDhikr(), /الظهور على الشاشة/);
  channels.set("dhikr-reminders", { importance: 6 });
  notificationsGranted = false;
  assert.equal(await getDhikrDeliveryStatus(), "blocked");
  assert.equal(await rescheduleAll(noLocation), 0);
  assert.equal(pending.size, 0);
  notificationsGranted = true;

  await rescheduleAll(noLocation);
  exactAlarmGranted = false;
  await rescheduleAll(noLocation);
  assert.deepEqual([...pending.keys()], ["mihrab-dhikr-10-approximate-rotation-v2"]);
  await rescheduleAll({ ...noLocation, intervalMinutes: 30 });
  assert.deepEqual([...pending.keys()], ["mihrab-dhikr-30-approximate-rotation-v2"]);
  await rescheduleAll({ ...noLocation, speakDhikr: true });
  assert.deepEqual([...pending.keys()], ["mihrab-dhikr-10-approximate-rotation-v2-spoken"]);
  assert.equal(pending.get("mihrab-dhikr-10-approximate-rotation-v2-spoken").content.data.speak, true);
  assert.equal(pending.get("mihrab-dhikr-10-approximate-rotation-v2-spoken").trigger.channelId, "dhikr-reminders-spoken-v1");

  await rescheduleAll({ ...noLocation, notifyDhikr: false });
  assert.equal(pending.size, 0);

  await rescheduleAll({ ...noLocation, latitude: 30, longitude: 31, notifyAdhan: true, notifyPrepare: true });
  assert.equal(pending.size, 29, "one dhikr and two kinds of prayer alerts for 14 days on Android");
  const prepare = [...pending.values()].find((item) => item.content.data.kind === "prepare");
  const adhan = [...pending.values()].find((item) => item.content.data.kind === "adhan");
  assert.equal(adhan.trigger.date - prepare.trigger.date, 300_000);
  assert.equal(prepare.content.sound, "mihrab_preparation.wav");
  assert.equal(adhan.content.sound, false, "Android adhan audio is owned by AdhanPlayerService");
  assert.equal(channels.get(prepare.trigger.channelId).sound, prepare.content.sound);
  assert.equal(channels.get(adhan.trigger.channelId).sound, null);
  assert.notEqual(prepare.trigger.channelId, adhan.trigger.channelId);
  assert.match(adhan.identifier, /-approximate$/);
  assert.equal(await requestDhikrExactTiming(), true);
  await rescheduleAll({ ...noLocation, latitude: 30, longitude: 31, notifyAdhan: true, notifyPrepare: true });
  assert.equal(pending.size, 29);
  assert.ok([...pending.keys()].filter((id) => id.startsWith("mihrab-prayer-")).every((id) => id.endsWith("-exact")));
  await testDhikr();
  assert.equal(scheduled.at(-1).trigger.channelId, "dhikr-reminders");
  assert.equal(scheduled.at(-1).content.data.rotation, "test");
  assert.equal(pending.size, 29, "test notification leaves the saved schedule alone");
  assert.ok([...pending.values()].filter((item) => item.identifier.startsWith("mihrab-prayer-"))
    .every((item) => item.content.data.rotation === undefined), "rotation must not affect prayer alerts");

  await rescheduleAll({ ...noLocation, latitude: 30, longitude: 31, notifyAdhan: true, notifyPrepare: true, prepareMinutes: 15 });
  const prepare15 = [...pending.values()].find((item) => item.content.data.kind === "prepare");
  const adhan15 = [...pending.values()].find((item) => item.content.data.kind === "adhan");
  assert.equal(adhan15.trigger.date - prepare15.trigger.date, 900_000, "custom 15-minute prepare lead time");

  await rescheduleAll({
    ...noLocation,
    latitude: 30,
    longitude: 31,
    notifyAdhan: true,
    notifyPrepare: true,
    prayerAlerts: { fajr: false, dhuhr: true, asr: true, maghrib: true, isha: true },
  });
  assert.equal(pending.size, 1, "disabling fajr skips fajr prayer alerts while keeping dhikr");

  stubs["react-native"].Platform.OS = "ios";
  await rescheduleAll(noLocation);
  assert.deepEqual([...pending.keys()], ["mihrab-dhikr-10"]);
  assert.equal(pending.get("mihrab-dhikr-10").content.data.rotation, undefined);
  await rescheduleAll({ ...noLocation, latitude: 30, longitude: 31, notifyAdhan: true, notifyPrepare: true });
  assert.equal(pending.size, 11, "one dhikr and two kinds of prayer alerts for 5 days on iOS");
  console.log("Reminder scheduling: rotation payload, migration, timing permissions, interval, disable, per-prayer, lead time, and 14d Android / 5d iOS alerts passed.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
