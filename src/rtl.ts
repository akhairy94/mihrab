import { I18nManager } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { reloadAppAsync } from "expo";

const RELOAD_KEY = "mihrab.layout.ltr.reload.v1";

/**
 * Keep a stable Arabic UI layout regardless of device language.
 * The app uses manual RTL styles (textAlign/row-reverse), so the native
 * layout direction must stay LTR — forcing RTL double-flips those styles.
 */
export function ensureRtlLayout() {
  I18nManager.allowRTL(false);
  if (!I18nManager.isRTL) {
    void AsyncStorage.removeItem(RELOAD_KEY);
    return;
  }
  I18nManager.forceRTL(false);
  void (async () => {
    try {
      const already = await AsyncStorage.getItem(RELOAD_KEY);
      if (already === "1") return;
      await AsyncStorage.setItem(RELOAD_KEY, "1");
      await reloadAppAsync("Stabilize LTR layout for Arabic UI");
    } catch {
      // Cold start after install still applies the persisted forceRTL(false).
    }
  })();
}
