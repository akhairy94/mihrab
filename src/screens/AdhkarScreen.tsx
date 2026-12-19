import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRoute, type RouteProp } from "@react-navigation/native";
import { Choice, Screen } from "../components";
import { sessionById, sessions, tasbihPhrases, type DhikrItem } from "../adhkar";
import { useApp, useTheme } from "../context";
import { arabicNumber, formatClock } from "../format";
import { afterPrayerAdhkar } from "../hisn";
import { openMushaf } from "../navigationRef";
import { prayerPeriod, recommendedSession } from "../prayer";
import {
  defaultTasbihState,
  loadSessionProgress,
  loadTasbihState,
  saveSessionProgress,
  saveTasbihState,
  type SessionProgress,
  type TasbihState,
  type TasbihTarget,
} from "../progress";
import { pageForAyah } from "../quran";
import { fonts, rtl, type ThemeColors } from "../theme";
import type { FontScaleId, SessionId } from "../types";
import type { RootTabParamList } from "../navigation";

const empty: SessionProgress = { counts: {}, done: {} };
type AdhkarTab = SessionId | "tasbih";

const fontMetrics: Record<FontScaleId, { fontSize: number; lineHeight: number }> = {
  sm: { fontSize: 16, lineHeight: 28 },
  md: { fontSize: 18, lineHeight: 32 },
  lg: { fontSize: 22, lineHeight: 38 },
};
const fontOrder: FontScaleId[] = ["sm", "md", "lg"];
const tasbihTargets: { value: TasbihTarget; label: string }[] = [
  { value: 33, label: "٣٣" },
  { value: 99, label: "٩٩" },
  { value: 100, label: "١٠٠" },
  { value: 0, label: "مفتوح" },
];

export function AdhkarScreen() {
  const route = useRoute<RouteProp<RootTabParamList, "Adhkar">>();
  const { settings, updateSettings } = useApp();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const routeSession = route.params?.session;
  const [choice, setChoice] = useState<{ routeSession?: SessionId; tab: AdhkarTab }>();
  const defaultSession = useMemo(() => recommendedSession(settings), [settings]);
  const activeTab: AdhkarTab = choice && choice.routeSession === routeSession ? choice.tab : routeSession ?? defaultSession;
  const isTasbih = activeTab === "tasbih";
  const sessionId: SessionId = isTasbih ? "morning" : activeTab;

  const [progress, setProgress] = useState<SessionProgress>(empty);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [activePeriod, setActivePeriod] = useState<ReturnType<typeof prayerPeriod>>(null);
  const [hideCompleted, setHideCompleted] = useState(false);

  const [tasbih, setTasbih] = useState<TasbihState>(defaultTasbihState);
  const [tasbihReady, setTasbihReady] = useState(false);

  const session = sessionById(sessionId);
  const after = !isTasbih && sessionId === "after";
  const period = after ? activePeriod : null;
  const items = after ? afterPrayerAdhkar(period?.current.key) : session.items;
  const storageKey = after && period ? `after:${period.current.at.getTime()}` : sessionId;
  const textMetric = fontMetrics[settings.adhkarFontSize ?? "md"];

  useFocusEffect(useCallback(() => {
    if (!after) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      const next = prayerPeriod(settings, now);
      setActivePeriod((old) =>
        old?.current.at.getTime() === next?.current.at.getTime() &&
        old?.next.at.getTime() === next?.next.at.getTime() ? old : next,
      );
      const untilBoundary = next ? next.next.at.getTime() - now.getTime() : 60_000;
      timer = setTimeout(refresh, Math.min(60_000, untilBoundary + 20));
    };
    refresh();
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => { clearTimeout(timer); app.remove(); };
  }, [after, settings]));

  useEffect(() => {
    if (isTasbih) return;
    let active = true;
    void loadSessionProgress(storageKey).then((loaded) => {
      if (!active) return;
      setProgress(loaded);
      setReadyKey(storageKey);
    });
    return () => { active = false; };
  }, [isTasbih, storageKey]);

  useEffect(() => {
    if (isTasbih || readyKey !== storageKey) return;
    void saveSessionProgress(storageKey, progress);
  }, [isTasbih, progress, readyKey, storageKey]);

  useEffect(() => {
    let active = true;
    void loadTasbihState().then((loaded) => {
      if (!active) return;
      setTasbih(loaded);
      setTasbihReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!tasbihReady) return;
    void saveTasbihState(tasbih);
  }, [tasbih, tasbihReady]);

  const totals = useMemo(() => {
    let completed = 0;
    let hasAnyProgress = false;
    for (const item of items) {
      const key = item.id;
      const target = item.target ?? 0;
      if (target > 0) {
        const count = progress.counts[key] ?? 0;
        if (count > 0) hasAnyProgress = true;
        if (count >= target) completed += 1;
      } else if (progress.done[key]) {
        hasAnyProgress = true;
        completed += 1;
      }
    }
    return { completed, total: items.length, hasAnyProgress };
  }, [items, progress]);

  const visibleItems = useMemo(() => {
    if (!hideCompleted) return items;
    return items.filter((item) => {
      const target = item.target ?? 0;
      return target > 0 ? (progress.counts[item.id] ?? 0) < target : !progress.done[item.id];
    });
  }, [hideCompleted, items, progress]);

  const tapCount = (item: DhikrItem, key: string) => {
    const target = item.target ?? 0;
    if (target <= 0) return;
    setProgress((current) => {
      const value = current.counts[key] ?? 0;
      const next = value >= target ? 0 : value + 1;
      return { ...current, counts: { ...current.counts, [key]: next } };
    });
    if (Platform.OS !== "web") void Haptics.selectionAsync();
  };

  const stepFontSize = (delta: -1 | 1) => {
    const currentIndex = fontOrder.indexOf(settings.adhkarFontSize ?? "md");
    const nextIndex = Math.min(fontOrder.length - 1, Math.max(0, currentIndex + delta));
    updateSettings({ adhkarFontSize: fontOrder[nextIndex] });
  };

  const tapTasbih = () => {
    let hitTarget = false;
    setTasbih((current) => {
      const nextCount = current.target > 0 && current.count >= current.target ? 1 : current.count + 1;
      hitTarget = current.target > 0 && nextCount === current.target;
      return { ...current, count: nextCount, totalToday: current.totalToday + 1 };
    });
    if (Platform.OS !== "web") {
      if (hitTarget) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }
  };

  const subtitle = isTasbih
    ? `إجمالي اليوم: ${arabicNumber(tasbih.totalToday)} تسبيحة`
    : period
      ? `بعد ${period.current.name} · حتى أذان ${period.next.name} ${formatClock(period.next.at)}`
      : session.lead;

  return (
    <Screen title="الأذكار" subtitle={subtitle}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.choices}>
          {sessions.map((item) => (
            <Choice
              key={item.id}
              label={item.title}
              active={item.id === activeTab}
              onPress={() => setChoice({ routeSession, tab: item.id })}
            />
          ))}
          <Choice
            label="السبحة"
            active={isTasbih}
            onPress={() => setChoice({ routeSession, tab: "tasbih" })}
          />
        </View>

        {isTasbih ? (
          <View style={styles.tasbihContainer}>
            <View style={styles.choices}>
              {tasbihPhrases.map((phrase, index) => (
                <Choice
                  key={phrase}
                  label={phrase}
                  active={tasbih.phraseIndex === index}
                  onPress={() => setTasbih((current) => ({ ...current, phraseIndex: index, count: 0 }))}
                />
              ))}
            </View>

            <View style={styles.tasbihTargets}>
              <Text style={styles.tasbihLabel}>الهدف:</Text>
              {tasbihTargets.map(({ value, label }) => (
                <Choice
                  key={value}
                  label={label}
                  active={tasbih.target === value}
                  onPress={() => setTasbih((current) => ({ ...current, target: value, count: 0 }))}
                />
              ))}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${tasbihPhrases[tasbih.phraseIndex] ?? tasbihPhrases[0]}، العدد ${arabicNumber(tasbih.count)}`}
              onPress={tapTasbih}
              style={({ pressed }) => [
                styles.tasbihCircle,
                tasbih.target > 0 && tasbih.count >= tasbih.target && styles.tasbihCircleDone,
                pressed && styles.tasbihPressed,
              ]}
            >
              <Text style={styles.tasbihPhrase}>{tasbihPhrases[tasbih.phraseIndex] ?? tasbihPhrases[0]}</Text>
              <Text style={styles.tasbihCount}>{arabicNumber(tasbih.count)}</Text>
              <Text style={styles.tasbihGoal}>
                {tasbih.target > 0 ? `من ${arabicNumber(tasbih.target)}` : "اضغط للتسبيح"}
              </Text>
            </Pressable>

            <View style={styles.tasbihFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setTasbih((current) => ({ ...current, count: 0 }))}
                style={({ pressed }) => [styles.controlChip, pressed && styles.pressed]}
              >
                <Text style={styles.controlText}>تصفير العداد</Text>
              </Pressable>
              <Text style={styles.tasbihToday}>إجمالي اليوم: {arabicNumber(tasbih.totalToday)}</Text>
            </View>
          </View>
        ) : (
          <>
            {totals.total > 0 && (
              <View style={styles.progressBlock}>
                <Text style={styles.progressText}>
                  {totals.completed >= totals.total
                    ? `تمّت ${session.title}`
                    : `${arabicNumber(totals.completed)} / ${arabicNumber(totals.total)}`}
                </Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${Math.round((totals.completed / totals.total) * 100)}%` }]} />
                </View>
              </View>
            )}

            <View style={styles.controlsRow}>
              <View style={styles.fontControls}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="تصغير الخط"
                  onPress={() => stepFontSize(-1)}
                  style={({ pressed }) => [styles.controlChip, pressed && styles.pressed]}
                >
                  <Text style={styles.controlText}>أ-</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="تكبير الخط"
                  onPress={() => stepFontSize(1)}
                  style={({ pressed }) => [styles.controlChip, pressed && styles.pressed]}
                >
                  <Text style={styles.controlText}>أ+</Text>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => setHideCompleted((value) => !value)}
                style={({ pressed }) => [styles.controlChip, hideCompleted && styles.controlChipActive, pressed && styles.pressed]}
              >
                <Text style={[styles.controlText, hideCompleted && styles.controlTextActive]}>
                  {hideCompleted ? "إظهار الكل" : "إخفاء المكتمل"}
                </Text>
              </Pressable>
              {totals.hasAnyProgress ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setProgress(empty)}
                  style={({ pressed }) => [styles.controlChip, pressed && styles.pressed]}
                >
                  <Text style={styles.resetText}>إعادة تعيين</Text>
                </Pressable>
              ) : null}
            </View>

            {after && !period && <Text style={styles.note}>حدد المدينة أو الموقع لعرض الأذكار الخاصة بالصلاة الحالية.</Text>}
            <Text style={styles.note}>المصدر: حصن المسلم</Text>

            {visibleItems.length === 0 && hideCompleted ? (
              <Text style={styles.doneBanner}>{`تقبّل الله! أتممت ${session.title}.`}</Text>
            ) : null}

            {visibleItems.map((item) => {
              const key = item.id;
              const count = progress.counts[key] ?? 0;
              const target = item.target ?? 0;
              const finished = target > 0 ? count >= target : !!progress.done[key];
              return (
                <View key={`${storageKey}:${key}`} style={[styles.item, finished && styles.itemDone]}>
                  <Pressable
                    accessibilityRole="button"
                    style={({ pressed }) => pressed && styles.pressed}
                    onPress={() =>
                      target > 0
                        ? tapCount(item, key)
                        : setProgress((current) => ({
                            ...current,
                            done: { ...current.done, [key]: !current.done[key] },
                          }))
                    }
                  >
                    <Text style={[styles.itemText, textMetric]}>{item.text}</Text>
                    {target > 0 && (
                      <Text style={styles.count}>
                        {arabicNumber(count)} / {arabicNumber(target)}
                        {finished ? " · تم" : " · اضغط للعد"}
                      </Text>
                    )}
                    {item.note && <Text style={styles.note}>{item.note}</Text>}
                    {target === 0 && <Text style={styles.note}>{finished ? "تم" : "اضغط لتعليمها كمقروءة"}</Text>}
                  </Pressable>
                  {item.surah && item.ayah ? (
                    <Pressable accessibilityRole="button" onPress={() => openMushaf(pageForAyah(item.surah ?? 1, item.ayah ?? 1))}>
                      <Text style={styles.open}>فتح في المصحف</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  choices: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  progressBlock: { gap: 8 },
  progressText: { ...rtl, color: colors.greenDeep, fontWeight: "700", fontFamily: fonts.body },
  barTrack: { height: 6, borderRadius: 999, backgroundColor: colors.line, overflow: "hidden" },
  barFill: { height: 6, backgroundColor: colors.green },
  controlsRow: { flexDirection: "row-reverse", flexWrap: "wrap", alignItems: "center", gap: 8 },
  fontControls: { flexDirection: "row-reverse", gap: 6 },
  controlChip: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  controlChipActive: { backgroundColor: colors.green, borderColor: colors.green },
  controlText: { color: colors.greenDeep, fontSize: 13, fontWeight: "600", fontFamily: fonts.body },
  controlTextActive: { color: "#f7f3ea" },
  resetText: { color: colors.danger, fontSize: 13, fontWeight: "600", fontFamily: fonts.body },
  doneBanner: {
    ...rtl,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.green,
    padding: 16,
    color: colors.greenDeep,
    fontSize: 16,
    fontWeight: "700",
    fontFamily: fonts.body,
  },
  item: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  itemDone: { borderColor: colors.green },
  itemText: { ...rtl, color: colors.ink, fontFamily: fonts.body },
  note: { ...rtl, color: colors.gold, fontSize: 13, fontFamily: fonts.body },
  count: { ...rtl, color: colors.greenDeep, fontSize: 22, fontWeight: "700", fontFamily: fonts.body },
  open: { ...rtl, color: colors.green, fontWeight: "700", fontFamily: fonts.body },
  tasbihContainer: { gap: 16, alignItems: "center", paddingTop: 4 },
  tasbihTargets: { flexDirection: "row-reverse", flexWrap: "wrap", alignItems: "center", gap: 8, alignSelf: "stretch" },
  tasbihLabel: { ...rtl, color: colors.muted, fontSize: 14, fontFamily: fonts.body },
  tasbihCircle: {
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: colors.heroBg,
    borderWidth: 4,
    borderColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    marginVertical: 8,
    gap: 6,
  },
  tasbihCircleDone: { backgroundColor: colors.green },
  tasbihPressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  tasbihPhrase: { ...rtl, textAlign: "center", color: "#d7c7a2", fontSize: 15, fontFamily: fonts.body },
  tasbihCount: { color: "#f7f3ea", fontSize: 52, fontWeight: "700", fontVariant: ["tabular-nums"], fontFamily: fonts.display },
  tasbihGoal: { color: "#d7c7a2", fontSize: 13, fontFamily: fonts.body },
  tasbihFooter: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", alignSelf: "stretch" },
  tasbihToday: { ...rtl, color: colors.muted, fontSize: 14, fontFamily: fonts.body },
  pressed: { opacity: 0.85 },
});
