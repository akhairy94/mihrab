import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRoute, type RouteProp } from "@react-navigation/native";
import { Choice, Screen } from "../components";
import { sessionById, sessions, type DhikrItem } from "../adhkar";
import { useApp } from "../context";
import { arabicNumber, formatClock } from "../format";
import { afterPrayerAdhkar } from "../hisn";
import { openMushaf } from "../navigationRef";
import { prayerPeriod } from "../prayer";
import { loadSessionProgress, saveSessionProgress, type SessionProgress } from "../progress";
import { pageForAyah } from "../quran";
import { colors, fonts, rtl } from "../theme";
import type { SessionId } from "../types";
import type { RootTabParamList } from "../navigation";

const empty: SessionProgress = { counts: {}, done: {} };

export function AdhkarScreen() {
  const route = useRoute<RouteProp<RootTabParamList, "Adhkar">>();
  const { settings } = useApp();
  const routeSession = route.params?.session;
  const [choice, setChoice] = useState<{ routeSession?: SessionId; session: SessionId }>();
  const sessionId = choice && choice.routeSession === routeSession ? choice.session : routeSession ?? "morning";
  const [progress, setProgress] = useState<SessionProgress>(empty);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [activePeriod, setActivePeriod] = useState<ReturnType<typeof prayerPeriod>>(null);

  const session = sessionById(sessionId);
  const after = sessionId === "after";
  const period = after ? activePeriod : null;
  const items = after ? afterPrayerAdhkar(period?.current.key) : session.items;
  const storageKey = after && period ? `after:${period.current.at.getTime()}` : sessionId;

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
    let active = true;
    void loadSessionProgress(storageKey).then((loaded) => {
      if (!active) return;
      setProgress(loaded);
      setReadyKey(storageKey);
    });
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => {
    if (readyKey !== storageKey) return;
    void saveSessionProgress(storageKey, progress);
  }, [progress, readyKey, storageKey]);

  const totals = useMemo(() => {
    let completed = 0;
    for (const item of items) {
      const key = item.id;
      const target = item.target ?? 0;
      if (target > 0) {
        if ((progress.counts[key] ?? 0) >= target) completed += 1;
      } else if (progress.done[key]) {
        completed += 1;
      }
    }
    return { completed, total: items.length };
  }, [items, progress]);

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

  return (
    <Screen title="الأذكار" subtitle={period ? `بعد ${period.current.name} · حتى أذان ${period.next.name} ${formatClock(period.next.at)}` : session.lead}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.choices}>
          {sessions.map((item) => (
            <Choice
              key={item.id}
              label={item.title}
              active={item.id === sessionId}
              onPress={() => setChoice({ routeSession, session: item.id })}
            />
          ))}
        </View>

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

        {after && !period && <Text style={styles.note}>حدد المدينة أو الموقع لعرض الأذكار الخاصة بالصلاة الحالية.</Text>}
        {sessionId !== "sleep" && <Text style={styles.note}>المصدر: حصن المسلم</Text>}

        {items.map((item) => {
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
                <Text style={styles.itemText}>{item.text}</Text>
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
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  choices: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  progressBlock: { gap: 8 },
  progressText: { ...rtl, color: colors.greenDeep, fontWeight: "700", fontFamily: fonts.body },
  barTrack: { height: 6, borderRadius: 999, backgroundColor: colors.line, overflow: "hidden" },
  barFill: { height: 6, backgroundColor: colors.green },
  item: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  itemDone: { borderColor: colors.green },
  itemText: { ...rtl, fontSize: 18, lineHeight: 32, color: colors.ink, fontFamily: fonts.body },
  note: { ...rtl, color: colors.gold, fontSize: 13, fontFamily: fonts.body },
  count: { ...rtl, color: colors.greenDeep, fontSize: 22, fontWeight: "700", fontFamily: fonts.body },
  open: { ...rtl, color: colors.green, fontWeight: "700", fontFamily: fonts.body },
  pressed: { opacity: 0.85 },
});
