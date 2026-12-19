import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Accelerometer } from "expo-sensors";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PrimaryButton, Screen } from "../components";
import { calibratedHeading, distanceToKaabaKm, smoothHeading, turnDelta, type CompassReading } from "../compass";
import { useApp, useTheme } from "../context";
import { arabicNumber } from "../format";
import { qiblaBearing } from "../prayer";
import type { RootTabParamList } from "../navigation";
import { rtl, type ThemeColors } from "../theme";

type CompassState = "waiting" | "permission" | "unavailable" | "calibrate" | "live";

export function QiblaScreen() {
  const { settings } = useApp();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList, "Qibla">>();
  const bearing = qiblaBearing(settings);
  const distanceKm =
    settings.latitude != null && settings.longitude != null
      ? Math.round(distanceToKaabaKm(settings.latitude, settings.longitude))
      : null;

  const [reading, setReading] = useState<CompassReading | null>(null);
  const [compass, setCompass] = useState<CompassState>("waiting");
  const [retryToken, setRetryToken] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [tilt, setTilt] = useState<{ x: number; y: number } | null>(null);
  const wasAligned = useRef(false);

  const roseAnim = useMemo(() => new Animated.Value(0), []);
  const needleAnim = useMemo(() => new Animated.Value(0), []);
  const roseAngle = useRef(0);
  const needleAngle = useRef(0);

  useFocusEffect(useCallback(() => {
    if (bearing == null || retryToken < 0) return;
    let active = true;
    let subscription: Location.LocationSubscription | undefined;
    let accelSub: { remove: () => void } | undefined;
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

      const accelAvailable = await Accelerometer.isAvailableAsync().catch(() => false);
      if (active && accelAvailable) {
        Accelerometer.setUpdateInterval(220);
        accelSub = Accelerometer.addListener(({ x, y }) => {
          if (active) setTilt({ x, y });
        });
      }
    })().catch(unavailable);
    return () => {
      active = false;
      clearTimeout(timeout);
      subscription?.remove();
      accelSub?.remove();
    };
  }, [bearing, retryToken]));

  const heading = reading?.heading;
  const delta = bearing == null || heading == null ? null : turnDelta(bearing, heading);
  const hasTrueHeading = reading?.reference === "true";
  const aligned = hasTrueHeading && delta != null && Math.abs(delta) < 6;
  const dialRotation = delta ?? bearing ?? 0;
  const roseTarget = -(heading ?? 0);
  const isTilted = tilt != null && (Math.abs(tilt.x) > 0.35 || Math.abs(tilt.y) > 0.35);

  useEffect(() => {
    const nextRose = roseAngle.current + turnDelta(roseTarget, roseAngle.current);
    roseAngle.current = nextRose;
    const nextNeedle = needleAngle.current + turnDelta(dialRotation, needleAngle.current);
    needleAngle.current = nextNeedle;

    Animated.parallel([
      Animated.timing(roseAnim, { toValue: nextRose, duration: 140, useNativeDriver: true }),
      Animated.timing(needleAnim, { toValue: nextNeedle, duration: 140, useNativeDriver: true }),
    ]).start();
  }, [dialRotation, needleAnim, roseAnim, roseTarget]);

  useEffect(() => {
    if (aligned && !wasAligned.current && Platform.OS !== "web") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasAligned.current = aligned;
  }, [aligned]);

  const requestCompassPermission = async () => {
    const result = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (result?.granted) {
      setRetryToken((token) => token + 1);
    }
  };

  let status = "حدد موقعك أولًا حتى نعرف اتجاه القبلة.";
  if (bearing != null && compass === "waiting") status = "جارٍ قراءة البوصلة…";
  else if (bearing != null && compass === "calibrate") status = "حرّك الهاتف على شكل ٨ بعيدًا عن المعادن.";
  else if (bearing != null && compass === "permission") status = "اسمح بالموقع لتعمل البوصلة.";
  else if (bearing != null && heading == null) status = "البوصلة غير متاحة. الشمال أعلى الدائرة.";
  else if (bearing != null && !hasTrueHeading) status = "الاتجاه تقريبي بدون شمال جغرافي.";
  else if (aligned) status = "أنت على القبلة.";
  else if (delta != null && delta > 0) status = `در يمينًا ${arabicNumber(Math.round(delta))}°`;
  else if (delta != null) status = `در يسارًا ${arabicNumber(Math.round(Math.abs(delta)))}°`;

  const roseRotate = roseAnim.interpolate({
    inputRange: [-3600, 3600],
    outputRange: ["-3600deg", "3600deg"],
  });
  const needleRotate = needleAnim.interpolate({
    inputRange: [-3600, 3600],
    outputRange: ["-3600deg", "3600deg"],
  });
  const bubbleX = tilt ? Math.max(-16, Math.min(16, tilt.x * 28)) : 0;
  const bubbleY = tilt ? Math.max(-16, Math.min(16, -tilt.y * 28)) : 0;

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
                <Animated.View style={[styles.rose, { transform: [{ rotate: roseRotate }] }]}>
                  <Text style={styles.north}>ش</Text>
                </Animated.View>
                <Animated.View style={[styles.rose, { transform: [{ rotate: needleRotate }] }]}>
                  <View style={styles.arrowHead} />
                  <View style={styles.needle} />
                </Animated.View>
                {tilt ? (
                  <View style={styles.levelRing}>
                    <View
                      style={[
                        styles.levelBubble,
                        isTilted && styles.levelBubbleTilted,
                        { transform: [{ translateX: bubbleX }, { translateY: bubbleY }] },
                      ]}
                    />
                  </View>
                ) : null}
              </View>
            </View>
            <Text style={[styles.status, aligned && styles.statusAligned]}>{status}</Text>
            {isTilted ? <Text style={styles.tiltHint}>ضع الهاتف أفقيًا لدقة أعلى</Text> : null}
            {compass === "permission" ? (
              <PrimaryButton label="السماح بالموقع للبوصلة" onPress={() => void requestCompassPermission()} />
            ) : null}
            <Text style={styles.meta}>
              {`السمت ${arabicNumber(Math.round(bearing))}° من الشمال`}
              {distanceKm != null ? ` · المسافة للكعبة ${arabicNumber(distanceKm.toLocaleString("en-US"))} كم` : ""}
            </Text>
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

const createStyles = (colors: ThemeColors) => StyleSheet.create({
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
  dialAligned: { borderColor: colors.gold, backgroundColor: colors.cardActive, borderWidth: 3 },
  rose: { position: "absolute", width: 240, height: 240, alignItems: "center" },
  arrowHead: {
    marginTop: 23, borderLeftWidth: 9, borderRightWidth: 9, borderBottomWidth: 17,
    borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: colors.gold,
  },
  needle: { width: 4, height: 78, backgroundColor: colors.gold, borderRadius: 2 },
  north: { position: "absolute", top: 14, color: colors.greenDeep, fontSize: 16 },
  levelRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  levelBubble: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.green,
    opacity: 0.7,
  },
  levelBubbleTilted: {
    backgroundColor: colors.danger,
  },
  tiltHint: {
    ...rtl,
    textAlign: "center",
    color: colors.danger,
    fontSize: 14,
    includeFontPadding: true,
  },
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
