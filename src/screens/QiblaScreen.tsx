import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Screen } from "../components";
import { calibratedHeading, smoothHeading, turnDelta, type CompassReading } from "../compass";
import { useApp } from "../context";
import { arabicNumber } from "../format";
import { qiblaBearing } from "../prayer";
import type { RootTabParamList } from "../navigation";
import { colors, rtl } from "../theme";

type CompassState = "waiting" | "permission" | "unavailable" | "calibrate" | "live";

export function QiblaScreen() {
  const { settings } = useApp();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList, "Qibla">>();
  const bearing = qiblaBearing(settings);
  const [reading, setReading] = useState<CompassReading | null>(null);
  const [compass, setCompass] = useState<CompassState>("waiting");
  const [showHelp, setShowHelp] = useState(false);
  const wasAligned = useRef(false);

  useFocusEffect(useCallback(() => {
    if (bearing == null) return;
    let active = true;
    let subscription: Location.LocationSubscription | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    function unavailable() {
      if (!active) return;
      clearTimeout(timeout);
      setReading(null);
      setCompass("unavailable");
    }

    void (async () => {
      setReading(null);
      setCompass("waiting");
      if (Platform.OS === "web") return unavailable();
      const permission = await Location.getForegroundPermissionsAsync();
      if (!active) return;
      if (!permission.granted) {
        setCompass("permission");
        return;
      }
      timeout = setTimeout(unavailable, 6500);
      const watch = await Location.watchHeadingAsync((heading) => {
        if (!active) return;
        clearTimeout(timeout);
        const next = calibratedHeading(heading);
        setReading((previous) => next && smoothHeading(previous, next));
        setCompass(next ? "live" : "calibrate");
      }, unavailable);
      if (active) subscription = watch;
      else watch.remove();
    })().catch(unavailable);
    return () => {
      active = false;
      clearTimeout(timeout);
      subscription?.remove();
    };
  }, [bearing]));

  const heading = reading?.heading;
  const delta = bearing == null || heading == null ? null : turnDelta(bearing, heading);
  const hasTrueHeading = reading?.reference === "true";
  const aligned = hasTrueHeading && delta != null && Math.abs(delta) < 6;
  const dialRotation = delta ?? bearing ?? 0;

  useEffect(() => {
    if (aligned && !wasAligned.current && Platform.OS !== "web") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasAligned.current = aligned;
  }, [aligned]);

  let status = "حدد موقعك أولًا حتى نعرف اتجاه القبلة.";
  if (bearing != null && compass === "waiting") status = "جارٍ قراءة البوصلة…";
  else if (bearing != null && compass === "calibrate") status = "حرّك الهاتف على شكل ٨ بعيدًا عن المعادن.";
  else if (bearing != null && compass === "permission") status = "اسمح بالموقع لتعمل البوصلة.";
  else if (bearing != null && heading == null) status = "البوصلة غير متاحة. الشمال أعلى الدائرة.";
  else if (bearing != null && !hasTrueHeading) status = "الاتجاه تقريبي بدون شمال جغرافي.";
  else if (aligned) status = "أنت على القبلة.";
  else if (delta != null && delta > 0) status = `در يمينًا ${arabicNumber(Math.round(delta))}°`;
  else if (delta != null) status = `در يسارًا ${arabicNumber(Math.round(Math.abs(delta)))}°`;

  return (
    <Screen title="القبلة" subtitle={settings.locationLabel ?? "حدد موقعك من الإعدادات"}>
      <ScrollView contentContainerStyle={styles.body}>
        {bearing == null ? (
          <Text style={styles.status}>بعد تحديد المدينة أو موقعك تظهر القبلة هنا.</Text>
        ) : (
          <>
            <View style={styles.stage}>
              <View style={styles.notch} />
              <Text style={styles.notchLabel}>{heading == null ? "الشمال" : "أعلى الهاتف"}</Text>
              <View style={[styles.dial, aligned && styles.dialAligned]}>
                <View style={[styles.rose, { transform: [{ rotate: `${-(heading ?? 0)}deg` }] }]}>
                  <Text style={styles.north}>ش</Text>
                </View>
                <View style={[styles.rose, { transform: [{ rotate: `${dialRotation}deg` }] }]}>
                  <View style={styles.arrowHead} />
                  <View style={styles.needle} />
                </View>
              </View>
            </View>
            <Text style={[styles.status, aligned && styles.statusAligned]}>{status}</Text>
            <Text style={styles.meta}>{`السمت ${arabicNumber(Math.round(bearing))} درجة من الشمال`}</Text>
            <Pressable onPress={() => setShowHelp((value) => !value)} style={styles.helpToggle}>
              <Text style={styles.helpToggleText}>{showHelp ? "إخفاء الشرح" : "كيف؟"}</Text>
            </Pressable>
            {showHelp ? (
              <Text style={styles.help}>
                أمسك الهاتف أفقيًا وأعلى الشاشة أمامك. استدر حتى يصل رأس السهم الذهبي إلى العلامة بالأعلى.
              </Text>
            ) : null}
          </>
        )}
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Settings")} style={styles.locationButton}>
          <Text style={styles.locationText}>تغيير الموقع من الإعدادات</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 22, paddingBottom: 24, gap: 12 },
  stage: { alignItems: "center", marginTop: 8 },
  notch: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 16,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: colors.greenDeep,
    marginBottom: 6,
  },
  notchLabel: { color: colors.greenDeep, marginBottom: 8, fontSize: 15, includeFontPadding: true },
  dial: {
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 2,
    borderColor: colors.green,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  dialAligned: { borderColor: colors.gold, backgroundColor: "#f3ecda", borderWidth: 3 },
  rose: { position: "absolute", width: 240, height: 240, alignItems: "center" },
  arrowHead: {
    marginTop: 23, borderLeftWidth: 9, borderRightWidth: 9, borderBottomWidth: 17,
    borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: colors.gold,
  },
  needle: { width: 4, height: 78, backgroundColor: colors.gold, borderRadius: 2 },
  north: { position: "absolute", top: 14, color: colors.greenDeep, fontSize: 16 },
  // System font + padding: Amiri+bold was clipping Arabic glyphs on Android.
  status: {
    ...rtl,
    textAlign: "center",
    fontSize: 22,
    color: colors.greenDeep,
    fontWeight: "700",
    lineHeight: 34,
    paddingHorizontal: 12,
    includeFontPadding: true,
  },
  statusAligned: { color: colors.green },
  meta: { ...rtl, textAlign: "center", color: colors.muted, fontSize: 15, lineHeight: 24, paddingHorizontal: 12, includeFontPadding: true },
  helpToggle: { alignSelf: "center", padding: 6 },
  helpToggleText: { color: colors.green, fontWeight: "700" },
  help: { ...rtl, textAlign: "center", color: colors.muted, lineHeight: 24, paddingHorizontal: 8, includeFontPadding: true },
  locationButton: { alignSelf: "center", padding: 10 },
  locationText: { color: colors.green, fontWeight: "700" },
});
