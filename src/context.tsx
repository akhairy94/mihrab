import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, useColorScheme } from "react-native";
import { locateDevice } from "./deviceLocation";
import { rescheduleAll } from "./notify";
import { loadSettings, saveSettings } from "./storage";
import { darkColors, lightColors, type ThemeColors } from "./theme";
import { defaultSettings, type AppSettings, type City } from "./types";

type AppContextValue = {
  ready: boolean;
  settings: AppSettings;
  scheduledCount: number;
  updateSettings: (patch: Partial<AppSettings>) => void;
  selectCity: (city: City) => void;
  refreshLocation: () => Promise<string>;
};

const AppContext = createContext<AppContextValue | null>(null);

function notifySignature(settings: AppSettings) {
  return JSON.stringify({
    method: settings.method,
    madhab: settings.madhab,
    notifyPrepare: settings.notifyPrepare,
    prepareMinutes: settings.prepareMinutes,
    notifyAdhan: settings.notifyAdhan,
    notifyDhikr: settings.notifyDhikr,
    speakDhikr: settings.speakDhikr,
    notifyDailyAdhkar: settings.notifyDailyAdhkar,
    prayerAlerts: settings.prayerAlerts,
    intervalMinutes: settings.intervalMinutes,
    latitude: settings.latitude,
    longitude: settings.longitude,
  });
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [ready, setReady] = useState(false);
  const [scheduledCount, setScheduledCount] = useState(0);
  const pendingLocation = useRef<Promise<string> | null>(null);
  const citySelection = useRef(0);

  useEffect(() => {
    void loadSettings().then(setSettings).catch(() => undefined).finally(() => setReady(true));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((current) => {
        const next = { ...current, ...patch };
        void saveSettings(next);
        return next;
      });
    },
    [],
  );

  const applyFix = useCallback(
    (latitude: number, longitude: number, locationLabel: string) => {
      updateSettings({ latitude, longitude, locationLabel });
    },
    [updateSettings],
  );

  const refreshLocation = useCallback(() => {
    if (pendingLocation.current) return pendingLocation.current;
    const selection = citySelection.current;
    const request = locateDevice().then(({ fix, message }) => {
      if (citySelection.current !== selection) return "تم الاحتفاظ بالمدينة التي اخترتها.";
      if (fix) applyFix(fix.coordinates.latitude, fix.coordinates.longitude, fix.label);
      return message;
    }).finally(() => { pendingLocation.current = null; });
    pendingLocation.current = request;
    return request;
  }, [applyFix]);

  const selectCity = useCallback(
    (city: City) => {
      citySelection.current += 1;
      applyFix(city.latitude, city.longitude, city.label);
    },
    [applyFix],
  );

  const signature = notifySignature(settings);
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void rescheduleAll(settingsRef.current).then((count) => {
      if (!cancelled) setScheduledCount(count);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ready, signature]);

  useEffect(() => {
    if (!ready) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void rescheduleAll(settingsRef.current).then(setScheduledCount).catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [ready]);

  const value = useMemo(
    () => ({ ready, settings, scheduledCount, updateSettings, selectCity, refreshLocation }),
    [ready, settings, scheduledCount, updateSettings, selectCity, refreshLocation],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}

export function useTheme(): { colors: ThemeColors; isDark: boolean } {
  const { settings } = useApp();
  const scheme = useColorScheme();
  const isDark = settings.themeMode === "dark" || (settings.themeMode === "system" && scheme === "dark");
  return useMemo(() => ({ colors: isDark ? darkColors : lightColors, isDark }), [isDark]);
}

