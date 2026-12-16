import * as LegacyLocation from "expo-location";
import { Platform } from "react-native";

type Coordinates = { latitude: number; longitude: number };
type TimedFix = { coordinates: Coordinates; timestamp: number };
type Fix = { coordinates: Coordinates; label: string };
export type LocationResult = { fix: Fix; message: string } | { message: string; fix?: undefined };

function within<T>(request: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    request.catch(() => null),
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms); }),
  ]).finally(() => clearTimeout(timer));
}

const recentAge = 15 * 60_000;

async function findFix(native?: typeof import("expo-location/next")): Promise<TimedFix | null> {
  if (!native) {
    const position = await within(LegacyLocation.getCurrentPositionAsync({
      accuracy: LegacyLocation.Accuracy.Balanced,
    }), 20000);
    return position && { coordinates: position.coords, timestamp: position.timestamp };
  }

  const { Location, LocationProfile } = native;
  // SDK 58's provider tries Google Play services and falls back to Android LocationManager.
  const position = await within(Location.getPosition({
    timeout: 23,
    maxCachedAge: 120,
    profile: LocationProfile.OTHER_NAVIGATION,
  }), Platform.OS === "android" ? 49000 : 25000);

  const isUsable = (fix: typeof position): fix is NonNullable<typeof position> =>
    !!fix && Date.now() - fix.timestamp <= recentAge &&
    (fix.horizontalAccuracy == null || fix.horizontalAccuracy <= 10_000);
  if (isUsable(position)) return position;

  if (Platform.OS === "android") {
    const network = await within(Location.getPosition({
      timeout: 5,
      maxCachedAge: 120,
      profile: LocationProfile.LOW_POWER,
    }), 11000);
    if (isUsable(network)) return network;
  }

  const last = await within(LegacyLocation.getLastKnownPositionAsync({
    maxAge: recentAge,
    requiredAccuracy: 10_000,
  }), 2500);
  return last && { coordinates: last.coords, timestamp: last.timestamp };
}

export async function locateDevice(): Promise<LocationResult> {
  try {
    if (Platform.OS === "web" && !globalThis.navigator?.geolocation) {
      return { message: "المتصفح لا يتيح الموقع. اختر مدينة." };
    }
    const native = Platform.OS === "web" ? undefined : await import("expo-location/next");
    const permission = native
      ? await native.Location.requestForegroundPermissions()
      : await LegacyLocation.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return { message: Platform.OS === "web"
        ? "اسمح للموقع من إعدادات المتصفح أو اختر مدينة."
        : "إذن الموقع غير متاح. من إعدادات الهاتف ← محراب ← الأذونات، اسمح بالموقع أثناء استخدام التطبيق أو اختر مدينة." };
    }
    if (native && !await native.Location.hasLocationServicesEnabled()) {
      return { message: "خدمة الموقع مقفلة في الهاتف. فعّلها من الإعدادات السريعة ثم أعد المحاولة." };
    }

    const position = await findFix(native);
    if (!position) {
      return { message: "لم يرسل الهاتف إحداثيات حديثة، ولم نغيّر موقعك المحفوظ. على أندرويد جرّب تفعيل «دقة الموقع من Google» أو افتح الخرائط حتى تُظهر موقعك، ثم حاول مجددًا. يمكنك أيضًا اختيار مدينة." };
    }

    const { coordinates, timestamp } = position;
    const places = Platform.OS === "web" ? null : await within(LegacyLocation.reverseGeocodeAsync(coordinates), 1500);
    const place = places?.[0];
    return {
      fix: { coordinates, label: place?.city ?? place?.district ?? place?.region ?? "موقعي" },
      message: Date.now() - timestamp > 2 * 60_000 ? "تم التحديث بآخر موقع حديث سجّله الهاتف." : "تم تحديث موقعك.",
    };
  } catch {
    return { message: "تعذّر الوصول إلى الموقع. تحقّق من إذن الموقع أو اختر مدينة." };
  }
}
