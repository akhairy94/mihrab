import { useEffect, useMemo, useState } from "react";
import { Animated, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Choice, Screen } from "../components";
import { useApp, useTheme } from "../context";
import { arabicNumber, dayKey, formatClock, formatHijri, formatRemaining } from "../format";
import type { RootTabParamList } from "../navigation";
import { openMushaf } from "../navigationRef";
import { addDays, daySunnahTimes, dayTimes, recommendedSession } from "../prayer";
import { fonts, rtl, type ThemeColors } from "../theme";
import { cities } from "../types";
import { checkGithubUpdate, type UpdateInfo } from "../updates";

export function HomeScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const isFocused = useIsFocused();
  const { settings, scheduledCount, refreshLocation, selectCity } = useApp();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [now, setNow] = useState(() => new Date());
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const pulse = useMemo(() => new Animated.Value(1), []);

  useEffect(() => {
    if (!isFocused) return;
    const tick = () => setNow(new Date());
    const immediate = setTimeout(tick, 0);
    let timer: ReturnType<typeof setInterval> | null = setInterval(tick, 1000);
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        tick();
        if (!timer) timer = setInterval(tick, 1000);
      } else {
        stop();
      }
    });
    return () => {
      clearTimeout(immediate);
      stop();
      appSub.remove();
    };
  }, [isFocused]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.92, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  useEffect(() => {
    void checkGithubUpdate().then(setUpdate).catch(() => undefined);
  }, []);

  const todayKey = dayKey(now);
  const schedule = useMemo(() => {
    const anchor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    const yesterday = dayTimes(settings, addDays(anchor, -1));
    const today = dayTimes(settings, anchor);
    const tomorrow = dayTimes(settings, addDays(anchor, 1));
    const sunnah = daySunnahTimes(settings, anchor);
    if (!today || !tomorrow) return null;
    const slots = [...(yesterday?.prayers ?? []), ...today.prayers, ...tomorrow.prayers]
      .filter((slot) => Number.isFinite(slot.at.getTime()))
      .sort((a, b) => a.at.getTime() - b.at.getTime());
    return { today, sunnah, slots };
    // Recompute only when the calendar day or calculation inputs change, not every second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey, settings.latitude, settings.longitude, settings.method, settings.madhab]);

  const times = schedule?.today ?? null;
  const sunnah = schedule?.sunnah ?? null;
  const endIndex = schedule ? schedule.slots.findIndex((slot) => slot.at.getTime() > now.getTime()) : -1;
  const upcoming = endIndex >= 0 && schedule ? schedule.slots[endIndex] : null;
  const period = endIndex > 0 && schedule ? { current: schedule.slots[endIndex - 1], next: schedule.slots[endIndex] } : null;
  const remaining = upcoming ? upcoming.at.getTime() - now.getTime() : 0;

  return (
    <Screen title="محراب" subtitle={formatHijri(now, settings.hijriOffset ?? 0)}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>الصلاة القادمة</Text>
          <Text style={styles.heroPrayer}>{upcoming ? upcoming.name : "حدد موقعك"}</Text>
          <Animated.Text style={[styles.heroCount, { opacity: pulse }]}>
            {upcoming ? formatRemaining(remaining) : "—"}
          </Animated.Text>
          <Text style={styles.heroMeta}>
            {settings.locationLabel ? settings.locationLabel : "بانتظار الموقع"}
            {scheduledCount > 0 ? ` · ${arabicNumber(scheduledCount)} تنبيهًا مجدولًا` : ""}
          </Text>
        </View>

        {times ? (
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              onPress={() => navigation.navigate("Adhkar", { session: recommendedSession(settings, now) })}
            >
              <Text style={styles.actionTitle}>أذكار الفترة</Text>
              <Text style={styles.actionMeta}>الصباح · المساء · بعد الصلاة</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              onPress={() => navigation.navigate("Qibla")}
            >
              <Text style={styles.actionTitle}>القبلة</Text>
              <Text style={styles.actionMeta}>اتّجه للكعبة الآن</Text>
            </Pressable>
          </View>
        ) : null}

        {update ? (
          <Pressable
            style={({ pressed }) => [styles.updateBanner, pressed && styles.pressed]}
            onPress={() => void Linking.openURL(update.apkUrl ?? update.url)}
          >
            <Text style={styles.updateTitle}>يتوفر تحديث {arabicNumber(update.latest)}</Text>
            <Text style={styles.updateMeta}>
              {update.apkUrl ? "اضغط لتحميل ملف التحديث مباشرة" : "اضغط لتحميل النسخة الجديدة"}
            </Text>
          </Pressable>
        ) : null}

        {times ? (
          <View style={styles.times}>
            {times.prayers.map((prayer) => {
              const started = prayer.at.getTime() <= now.getTime();
              // Bold the prayer in progress (from its adhan until the next).
              const current =
                period != null &&
                period.current.key === prayer.key &&
                period.current.at.getTime() === prayer.at.getTime();
              const sunrisePassed = times.sunrise.getTime() <= now.getTime();
              return (
                <View key={prayer.key}>
                  <View style={[styles.row, current && styles.rowActive]}>
                    <Text style={[styles.time, started && !current && styles.passed, current && styles.current]}>
                      {formatClock(prayer.at)}
                    </Text>
                    <Text style={[styles.name, started && !current && styles.passed, current && styles.current]}>
                      {prayer.name}
                    </Text>
                  </View>
                  {prayer.key === "fajr" ? (
                    <View style={styles.row}>
                      <Text style={[styles.time, sunrisePassed && styles.passed]}>{formatClock(times.sunrise)}</Text>
                      <Text style={[styles.name, sunrisePassed && styles.passed]}>الشروق</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.setupCard}>
            <Text style={styles.help}>
              {locationMessage ?? "الموقع يُستخدم مرة لحساب المواقيت والقبلة، ويبقى على الجهاز."}
            </Text>
            <Pressable
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              onPress={() => {
                if (locating) return;
                setLocating(true);
                setLocationMessage("جارٍ تحديد موقعك…");
                void refreshLocation().then((result) => {
                  setLocationMessage(result);
                  setLocating(false);
                });
              }}
            >
              <Text style={styles.buttonText}>{locating ? "جارٍ التحديد…" : "استخدام موقعي"}</Text>
            </Pressable>
            <View style={styles.cities}>
              {cities.slice(0, 4).map((city) => (
                <Choice
                  key={city.label}
                  label={city.label}
                  active={settings.locationLabel === city.label}
                  onPress={() => selectCity(city)}
                />
              ))}
            </View>
          </View>
        )}

        {sunnah ? (
          <View style={styles.sunnahRow}>
            <View style={styles.sunnahItem}>
              <Text style={styles.sunnahLabel}>الضحى</Text>
              <Text style={styles.sunnahTime}>{formatClock(sunnah.duha)}</Text>
            </View>
            <View style={styles.sunnahItem}>
              <Text style={styles.sunnahLabel}>منتصف الليل</Text>
              <Text style={styles.sunnahTime}>{formatClock(sunnah.middleOfTheNight)}</Text>
            </View>
            <View style={styles.sunnahItem}>
              <Text style={styles.sunnahLabel}>الثلث الأخير</Text>
              <Text style={styles.sunnahTime}>{formatClock(sunnah.lastThirdOfTheNight)}</Text>
            </View>
          </View>
        ) : null}

        <Pressable
          style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
          onPress={() => openMushaf(settings.lastPage)}
        >
          <Text style={styles.linkTitle}>متابعة المصحف</Text>
          <Text style={styles.linkMeta}>صفحة {arabicNumber(settings.lastPage)} من ٦٠٤</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  hero: {
    backgroundColor: colors.heroBg,
    borderRadius: 20,
    padding: 20,
  },
  heroLabel: { ...rtl, color: colors.heroAccent, fontSize: 14, fontFamily: fonts.body },
  heroPrayer: { ...rtl, color: colors.heroInk, fontSize: 36, fontWeight: "700", marginTop: 4, fontFamily: fonts.display },
  heroCount: { ...rtl, color: colors.heroInk, fontSize: 28, marginTop: 6, fontVariant: ["tabular-nums"], fontFamily: fonts.body },
  heroMeta: { ...rtl, color: colors.heroAccent, marginTop: 8, fontSize: 13, fontFamily: fonts.body },
  actions: { flexDirection: "row-reverse", gap: 10 },
  action: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: colors.green,
  },
  actionTitle: { ...rtl, color: colors.greenDeep, fontSize: 17, fontWeight: "700", fontFamily: fonts.display },
  actionMeta: { ...rtl, color: colors.muted, fontSize: 12, marginTop: 4, fontFamily: fonts.body },
  updateBanner: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.gold,
    padding: 14,
  },
  updateTitle: { ...rtl, color: colors.greenDeep, fontWeight: "700", fontFamily: fonts.body },
  updateMeta: { ...rtl, color: colors.gold, marginTop: 4, fontFamily: fonts.body },
  times: { paddingTop: 4 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  rowActive: { backgroundColor: colors.cardActive, borderRadius: 10, paddingHorizontal: 10, borderBottomWidth: 0 },
  name: { ...rtl, fontSize: 18, color: colors.ink, fontFamily: fonts.body },
  time: { fontSize: 18, color: colors.ink, fontFamily: fonts.body },
  passed: { color: colors.muted },
  current: { color: colors.green, fontWeight: "700" },
  sunnahRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  sunnahItem: { flex: 1, alignItems: "center", gap: 4 },
  sunnahLabel: { color: colors.muted, fontSize: 12, fontFamily: fonts.body },
  sunnahTime: { color: colors.greenDeep, fontSize: 14, fontWeight: "700", fontFamily: fonts.body },
  setupCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 8,
  },
  help: { ...rtl, color: colors.ink, padding: 12, lineHeight: 22, fontFamily: fonts.body },
  button: {
    marginHorizontal: 12,
    marginBottom: 12,
    backgroundColor: colors.green,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonText: { color: colors.onGreen, fontSize: 16, fontWeight: "600", fontFamily: fonts.body },
  cities: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, padding: 12 },
  linkRow: { paddingVertical: 10, paddingHorizontal: 4 },
  linkTitle: { ...rtl, fontSize: 18, color: colors.greenDeep, fontWeight: "700", fontFamily: fonts.display },
  linkMeta: { ...rtl, marginTop: 4, color: colors.gold, fontFamily: fonts.body },
  pressed: { opacity: 0.82 },
});
