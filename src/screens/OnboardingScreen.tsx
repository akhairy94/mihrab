import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Choice, PrimaryButton } from "../components";
import { useApp } from "../context";
import { arabicNumber } from "../format";
import { isExactTimingAvailable, requestDhikrExactTiming } from "../notify";
import * as Notifications from "expo-notifications";
import { saveOnboardingDone } from "../prefs";
import { colors, fonts, rtl } from "../theme";
import { cities } from "../types";

type Step = 0 | 1 | 2;

export function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const { refreshLocation, selectCity, settings } = useApp();
  const [step, setStep] = useState<Step>(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const finish = async () => {
    await saveOnboardingDone();
    onDone();
  };

  const nextFromLocation = () => {
    if (settings.latitude == null) {
      setMessage("حدد موقعك أو اختر مدينة للمتابعة.");
      return;
    }
    setMessage(null);
    setStep(1);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.body}>
        <Text style={styles.brand}>محراب</Text>
        <Text style={styles.step}>{`الخطوة ${arabicNumber(step + 1)} من ٣`}</Text>

        {step === 0 && (
          <>
            <Text style={styles.title}>أين تصلّي؟</Text>
            <Text style={styles.lead}>نحسب المواقيت والقبلة من موقعك. البيانات تبقى على الجهاز.</Text>
            <PrimaryButton
              label={busy ? "جارٍ التحديد…" : "استخدام موقعي"}
              disabled={busy}
              onPress={() => {
                setBusy(true);
                setMessage(null);
                void refreshLocation().then((result) => {
                  setMessage(result);
                  setBusy(false);
                });
              }}
            />
            <View style={styles.cities}>
              {cities.slice(0, 6).map((city) => (
                <Choice
                  key={city.label}
                  label={city.label}
                  active={settings.locationLabel === city.label}
                  onPress={() => {
                    selectCity(city);
                    setMessage(`تم اختيار ${city.label}`);
                  }}
                />
              ))}
            </View>
            {message ? <Text style={styles.message}>{message}</Text> : null}
            <PrimaryButton label="متابعة" onPress={nextFromLocation} />
          </>
        )}

        {step === 1 && (
          <>
            <Text style={styles.title}>تنبيهات الصلاة والذكر</Text>
            <Text style={styles.lead}>اسمح بالإشعارات ليصل الأذان وتذكير الذكر في وقتهم.</Text>
            <PrimaryButton
              label={busy ? "جارٍ…" : "السماح بالإشعارات"}
              disabled={busy}
              onPress={() => {
                if (Platform.OS === "web") {
                  setStep(2);
                  return;
                }
                setBusy(true);
                void Notifications.requestPermissionsAsync()
                  .then((result) => {
                    setMessage(result.granted ? "تم تفعيل الإشعارات." : "يمكنك تفعيلها لاحقًا من الإعدادات.");
                    setStep(2);
                  })
                  .finally(() => setBusy(false));
              }}
            />
            <Pressable onPress={() => setStep(2)} style={styles.skip}>
              <Text style={styles.skipText}>تخطي الآن</Text>
            </Pressable>
            {message ? <Text style={styles.message}>{message}</Text> : null}
          </>
        )}

        {step === 2 && (
          <>
            <Text style={styles.title}>توقيت دقيق للأذان</Text>
            <Text style={styles.lead}>على أندرويد، إذن المنبّهات يحسّن وصول الأذان في وقته.</Text>
            <PrimaryButton
              label={busy ? "جارٍ…" : "السماح بالتوقيت الدقيق"}
              disabled={busy}
              onPress={() => {
                if (Platform.OS !== "android") {
                  void finish();
                  return;
                }
                setBusy(true);
                void requestDhikrExactTiming()
                  .then(async (granted) => {
                    const available = await isExactTimingAvailable();
                    setMessage(granted || available ? "تم ضبط التوقيت الدقيق." : "يمكنك السماح لاحقًا من الإعدادات.");
                  })
                  .finally(() => {
                    setBusy(false);
                    void finish();
                  });
              }}
            />
            <Pressable onPress={() => void finish()} style={styles.skip}>
              <Text style={styles.skipText}>بدء استخدام محراب</Text>
            </Pressable>
            {message ? <Text style={styles.message}>{message}</Text> : null}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.greenDeep },
  body: { flex: 1, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 20, gap: 14 },
  brand: { ...rtl, color: "#d7c7a2", fontSize: 18, fontFamily: fonts.display },
  step: { ...rtl, color: "#a89878", fontSize: 13, fontFamily: fonts.body },
  title: { ...rtl, color: "#f7f3ea", fontSize: 30, fontWeight: "700", fontFamily: fonts.display, marginTop: 8 },
  lead: { ...rtl, color: "#d7c7a2", fontSize: 16, lineHeight: 26, fontFamily: fonts.body },
  cities: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  message: { ...rtl, color: "#d7c7a2", fontFamily: fonts.body },
  skip: { alignItems: "center", paddingVertical: 10 },
  skipText: { color: "#d7c7a2", fontWeight: "600", fontFamily: fonts.body },
});
