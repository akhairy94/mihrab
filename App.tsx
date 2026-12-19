import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import * as ScreenOrientation from "expo-screen-orientation";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider, useApp, useTheme } from "./src/context";
import { notesForVersion } from "./src/changelog";
import { RootNav } from "./src/navigation";
import { loadOnboardingDone, loadSeenVersion } from "./src/prefs";
import { ensureRtlLayout } from "./src/rtl";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { WhatsNewModal } from "./src/screens/WhatsNewModal";
import { appVersion } from "./src/updates";

SplashScreen.preventAutoHideAsync().catch(() => undefined);
ensureRtlLayout();

function Shell() {
  const { ready, settings } = useApp();
  const { isDark } = useTheme();
  const [fontsLoaded] = useFonts({
    NotoKufiArabic: require("./assets/fonts/NotoKufiArabic-Regular.ttf"),
    "NotoKufiArabic-Bold": require("./assets/fonts/NotoKufiArabic-Bold.ttf"),
  });
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const bootChecked = useRef(false);
  const bootReady = ready && fontsLoaded && onboardingDone !== null;

  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!ready || bootChecked.current) return;
    bootChecked.current = true;
    let active = true;
    void (async () => {
      const done = await loadOnboardingDone();
      // Existing installs that already chose a location skip the first-run flow.
      const migrated = done || settings.latitude != null;
      if (migrated && !done) {
        const { saveOnboardingDone } = await import("./src/prefs");
        await saveOnboardingDone();
      }
      if (!active) return;
      setOnboardingDone(migrated);
      const version = appVersion();
      const seen = await loadSeenVersion();
      if (notesForVersion(version).length > 0 && seen !== version) {
        setShowWhatsNew(true);
      }
    })();
    return () => { active = false; };
  }, [ready, settings.latitude]);

  const onLayout = useCallback(() => {
    if (bootReady) void SplashScreen.hideAsync();
  }, [bootReady]);

  if (!bootReady) return <View style={{ flex: 1, backgroundColor: "#0c2818" }} />;

  if (!onboardingDone) {
    return (
      <View style={{ flex: 1 }} onLayout={onLayout}>
        <StatusBar style="light" />
        <OnboardingScreen onDone={() => setOnboardingDone(true)} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <RootNav />
      <WhatsNewModal visible={showWhatsNew} onClose={() => setShowWhatsNew(false)} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
