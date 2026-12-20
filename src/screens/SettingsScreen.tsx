import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Choice, PrimaryButton, Screen, SectionLabel, SettingRow } from "../components";
import { normalizeArabic } from "../arabic";
import { useApp, useTheme } from "../context";
import { arabicNumber } from "../format";
import {
  getDhikrDeliveryStatus,
  isExactTimingAvailable,
  requestDhikrExactTiming,
  testAdhan,
  testDhikr,
  type DhikrDeliveryStatus,
} from "../notify";
import { prayerNames, prayerOrder } from "../prayer";
import { fonts, rtl, type ThemeColors } from "../theme";
import {
  cities,
  defaultPrayerAlerts,
  methodLabels,
  type HijriOffset,
  type IntervalMinutes,
  type MadhabId,
  type MushafTheme,
  type MushafWeight,
  type PrayerKey,
  type PrepareLeadMinutes,
  type ThemeMode,
} from "../types";
import { appVersion, checkGithubUpdateDetailed, type UpdateInfo } from "../updates";

export function SettingsScreen() {
  const { settings, updateSettings, refreshLocation, selectCity, scheduledCount } = useApp();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [message, setMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [dhikrMessage, setDhikrMessage] = useState<string | null>(null);
  const [testingDhikr, setTestingDhikr] = useState(false);
  const [testingAdhan, setTestingAdhan] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState<DhikrDeliveryStatus | null>(null);
  const [requestingTiming, setRequestingTiming] = useState(false);
  const [exactTiming, setExactTiming] = useState<boolean | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [methodQuery, setMethodQuery] = useState("");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const anyAlerts = settings.notifyDhikr || settings.notifyPrepare || settings.notifyAdhan || settings.notifyDailyAdhkar;
  const prayerAlerts = settings.prayerAlerts ?? defaultPrayerAlerts;

  useEffect(() => {
    if (!anyAlerts) return;
    let active = true;
    let generation = 0;
    const refresh = () => {
      const current = ++generation;
      void Promise.all([getDhikrDeliveryStatus(), isExactTimingAvailable()]).then(([status, timing]) => {
        if (active && current === generation) {
          setDeliveryStatus(status);
          setExactTiming(timing);
        }
      }).catch(() => undefined);
    };
    refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [anyAlerts, scheduledCount]);

  const showNotificationSettings = anyAlerts && (deliveryStatus === "blocked" || (settings.notifyDhikr && deliveryStatus === "quiet"));
  const methodLabel = methodLabels.find((item) => item.id === settings.method)?.label ?? settings.method;
  const filteredCities = useMemo(() => {
    const needle = normalizeArabic(cityQuery);
    return needle ? cities.filter((city) => normalizeArabic(city.label).includes(needle)) : cities;
  }, [cityQuery]);
  const filteredMethods = useMemo(() => {
    const needle = normalizeArabic(methodQuery);
    return needle ? methodLabels.filter((method) => normalizeArabic(method.label).includes(needle)) : methodLabels;
  }, [methodQuery]);

  const togglePrayerAlert = (key: PrayerKey) => {
    updateSettings({
      prayerAlerts: {
        ...prayerAlerts,
        [key]: !prayerAlerts[key],
      },
    });
  };

  return (
    <Screen title="الإعدادات" subtitle={scheduledCount > 0 ? `${arabicNumber(scheduledCount)} تنبيهًا في الانتظار` : undefined}>
      <ScrollView contentContainerStyle={styles.content}>
        <SectionLabel>المظهر</SectionLabel>
        <View style={styles.wrap}>
          {([
            ["system", "تلقائي"],
            ["light", "فاتح"],
            ["dark", "داكن"],
          ] as [ThemeMode, string][]).map(([id, label]) => (
            <Choice
              key={id}
              label={label}
              active={(settings.themeMode ?? "system") === id}
              onPress={() => updateSettings({ themeMode: id })}
            />
          ))}
        </View>
        <Text style={styles.subLabel}>لون ورق المصحف</Text>
        <View style={styles.wrap}>
          {([
            ["paper", "ورقي"],
            ["sepia", "دافئ"],
            ["night", "ليلي"],
          ] as [MushafTheme, string][]).map(([id, label]) => (
            <Choice
              key={id}
              label={label}
              active={(settings.mushafTheme ?? "paper") === id}
              onPress={() => updateSettings({ mushafTheme: id })}
            />
          ))}
        </View>
        <Text style={styles.subLabel}>وضوح وسماكة خط المصحف</Text>
        <View style={styles.wrap}>
          {([
            ["normal", "عادي"],
            ["medium", "أوضح"],
            ["bold", "عريض"],
          ] as [MushafWeight, string][]).map(([id, label]) => (
            <Choice
              key={id}
              label={label}
              active={(settings.mushafWeight ?? "medium") === id}
              onPress={() => updateSettings({ mushafWeight: id })}
            />
          ))}
        </View>

        <SectionLabel>الموقع</SectionLabel>
        <SettingRow
          label="المدينة الحالية"
          value={settings.locationLabel ?? "غير محدد"}
          onPress={() => { setCityQuery(""); setCityOpen(true); }}
        />
        <PrimaryButton
          label={locating ? "جارٍ التحديد…" : "تحديث من موقعي"}
          disabled={locating}
          onPress={() => {
            setLocating(true);
            setMessage("جارٍ تحديد موقعك…");
            void refreshLocation().then((result) => {
              setMessage(result);
              setLocating(false);
            });
          }}
        />
        {message ? <Text style={styles.message}>{message}</Text> : null}

        <SectionLabel>الحساب والتقويم</SectionLabel>
        <SettingRow
          label="طريقة الحساب"
          value={methodLabel}
          onPress={() => { setMethodQuery(""); setMethodOpen(true); }}
        />
        <View style={styles.wrap}>
          {([
            ["Shafi", "شافعي"],
            ["Hanafi", "حنفي"],
          ] as [MadhabId, string][]).map(([id, label]) => (
            <Choice key={id} label={label} active={settings.madhab === id} onPress={() => updateSettings({ madhab: id })} />
          ))}
        </View>
        <Text style={styles.subLabel}>تعديل التاريخ الهجري</Text>
        <View style={styles.wrap}>
          {([-2, -1, 0, 1, 2] as HijriOffset[]).map((offset) => (
            <Choice
              key={offset}
              label={offset === 0 ? "افتراضي" : offset > 0 ? `+${arabicNumber(offset)}` : `-${arabicNumber(Math.abs(offset))}`}
              active={(settings.hijriOffset ?? 0) === offset}
              onPress={() => updateSettings({ hijriOffset: offset })}
            />
          ))}
        </View>

        <SectionLabel>الأذان</SectionLabel>
        <Toggle
          label="تنبيه الاستعداد قبل الأذان"
          value={settings.notifyPrepare}
          onChange={(notifyPrepare) => updateSettings({ notifyPrepare })}
          colors={colors}
          styles={styles}
        />
        {settings.notifyPrepare && (
          <View style={styles.wrap}>
            {([5, 10, 15, 30] as PrepareLeadMinutes[]).map((minutes) => (
              <Choice
                key={minutes}
                label={`قبل ${arabicNumber(minutes)} ${minutes <= 10 ? "دقائق" : "دقيقة"}`}
                active={(settings.prepareMinutes ?? 5) === minutes}
                onPress={() => updateSettings({ prepareMinutes: minutes })}
              />
            ))}
          </View>
        )}
        <Toggle
          label="الأذان في وقت الصلاة"
          value={settings.notifyAdhan}
          onChange={(notifyAdhan) => updateSettings({ notifyAdhan })}
          colors={colors}
          styles={styles}
        />
        {(settings.notifyPrepare || settings.notifyAdhan) && (
          <>
            <Text style={styles.subLabel}>الصلوات المفعّلة للتنبيه</Text>
            <View style={styles.wrap}>
              {prayerOrder.map((key) => (
                <Choice
                  key={key}
                  label={prayerNames[key]}
                  active={prayerAlerts[key]}
                  onPress={() => togglePrayerAlert(key)}
                />
              ))}
            </View>
          </>
        )}
        <PrimaryButton
          label={testingAdhan ? "جارٍ…" : "جرّب الأذان الآن"}
          disabled={testingAdhan}
          onPress={() => {
            setTestingAdhan(true);
            void testAdhan().then((result) => {
              setDhikrMessage(result);
            }).finally(() => setTestingAdhan(false));
          }}
        />

        <SectionLabel>الذكر</SectionLabel>
        <Toggle
          label="تذكير أذكار الصباح والمساء"
          value={!!settings.notifyDailyAdhkar}
          onChange={(notifyDailyAdhkar) => updateSettings({ notifyDailyAdhkar })}
          colors={colors}
          styles={styles}
        />
        <Toggle
          label="إظهار إشعار ذكر دوري على الشاشة"
          value={settings.notifyDhikr}
          onChange={(notifyDhikr) => updateSettings({ notifyDhikr })}
          colors={colors}
          styles={styles}
        />
        {settings.notifyDhikr && (
          <>
            <Toggle
              label="قراءة إشعار الذكر بصوت مسموع (أندرويد)"
              value={!!settings.speakDhikr}
              onChange={(speakDhikr) => updateSettings({ speakDhikr })}
              colors={colors}
              styles={styles}
            />
            <View style={styles.wrap}>
              {([10, 30, 60] as IntervalMinutes[]).map((minutes) => (
                <Choice
                  key={minutes}
                  label={`كل ${arabicNumber(minutes)} ${minutes === 10 ? "دقائق" : "دقيقة"}`}
                  active={settings.intervalMinutes === minutes}
                  onPress={() => updateSettings({ intervalMinutes: minutes })}
                />
              ))}
            </View>
          </>
        )}
        <Text style={styles.hint}>
          تذكير مستقل عن الصلاة والموقع. إعدادات عدم الإزعاج والبطارية قد تؤثّر على ظهور الإشعار.
        </Text>

        {anyAlerts && exactTiming === false && (
          <>
            <Text style={styles.message}>اسمح لمحراب بضبط «المنبّهات والتذكيرات» لتحسين توقيت الأذان وتنبيه الاستعداد وتذكير الذكر.</Text>
            <PrimaryButton
              label="السماح بالتوقيت الدقيق"
              disabled={requestingTiming}
              onPress={() => {
                setRequestingTiming(true);
                setDhikrMessage(null);
                void requestDhikrExactTiming().then(async (granted) => {
                  setExactTiming(granted);
                  setDeliveryStatus(await getDhikrDeliveryStatus());
                  setDhikrMessage(granted ? "تم السماح بالتوقيت الدقيق." : "لم يُمنح الإذن. قد يتأخر التذكير.");
                }).catch(() => setDhikrMessage("تعذّر فتح إعدادات المنبّهات. افتحها من إعدادات أندرويد."))
                  .finally(() => setRequestingTiming(false));
              }}
            />
          </>
        )}
        {showNotificationSettings && (
          <>
            <Text style={styles.message}>
              {deliveryStatus === "blocked"
                ? "إشعارات محراب غير مسموح بها على الهاتف."
                : "فعّل «الظهور على الشاشة» لفئة «تذكير بالذكر» من إعدادات الإشعارات."}
            </Text>
            <PrimaryButton
              label="فتح إعدادات محراب على الهاتف"
              onPress={() => void Linking.openSettings().catch(() => setDhikrMessage("افتح إعدادات الهاتف ← التطبيقات ← محراب ← الإشعارات."))}
            />
          </>
        )}
        <PrimaryButton
          label={testingDhikr ? "جارٍ…" : "جرّب إشعار الذكر الآن"}
          disabled={testingDhikr}
          onPress={() => {
            setTestingDhikr(true);
            void testDhikr(!!settings.speakDhikr).then(async (result) => {
              setDhikrMessage(result);
              setDeliveryStatus(await getDhikrDeliveryStatus().catch(() => null));
            }).finally(() => setTestingDhikr(false));
          }}
        />
        {dhikrMessage && <Text accessibilityLiveRegion="polite" style={styles.message}>{dhikrMessage}</Text>}

        <SectionLabel>عن التطبيق</SectionLabel>
        <Text style={styles.about}>محراب · الإصدار {arabicNumber(appVersion())}</Text>
        <PrimaryButton
          label={checkingUpdate ? "جارٍ التحقق…" : "التحقق من التحديثات"}
          disabled={checkingUpdate}
          onPress={() => {
            setCheckingUpdate(true);
            setUpdateMessage(null);
            void checkGithubUpdateDetailed()
              .then((result) => {
                if (result.status === "update") {
                  setAvailableUpdate(result.update);
                  setUpdateMessage(`يتوفر إصدار جديد: ${arabicNumber(result.update.latest)}`);
                } else if (result.status === "upToDate") {
                  setAvailableUpdate(null);
                  setUpdateMessage("أنت تستخدم أحدث إصدار.");
                } else {
                  setUpdateMessage("تعذّر التحقق من التحديثات الآن.");
                }
              })
              .finally(() => setCheckingUpdate(false));
          }}
        />
        {updateMessage ? <Text accessibilityLiveRegion="polite" style={styles.message}>{updateMessage}</Text> : null}
        {availableUpdate ? (
          <PrimaryButton
            label={availableUpdate.apkUrl ? `تحميل الإصدار ${arabicNumber(availableUpdate.latest)}` : "فتح صفحة الإصدار"}
            onPress={() => void Linking.openURL(availableUpdate.apkUrl ?? availableUpdate.url)}
          />
        ) : null}
        <Text style={styles.hint}>الموقع والإعدادات تبقى على الجهاز. مواقيت الصلاة حسب الطريقة والمذهب المختارين.</Text>
      </ScrollView>

      <PickerModal
        visible={cityOpen}
        title="اختر المدينة"
        query={cityQuery}
        onQuery={setCityQuery}
        onClose={() => setCityOpen(false)}
        colors={colors}
        styles={styles}
      >
        {filteredCities.map((city) => (
          <Pressable
            key={city.label}
            style={styles.option}
            onPress={() => {
              selectCity(city);
              setCityOpen(false);
            }}
          >
            <Text style={styles.optionText}>{city.label}</Text>
          </Pressable>
        ))}
      </PickerModal>

      <PickerModal
        visible={methodOpen}
        title="طريقة الحساب"
        query={methodQuery}
        onQuery={setMethodQuery}
        onClose={() => setMethodOpen(false)}
        colors={colors}
        styles={styles}
      >
        {filteredMethods.map((method) => (
          <Pressable
            key={method.id}
            style={styles.option}
            onPress={() => {
              updateSettings({ method: method.id });
              setMethodOpen(false);
            }}
          >
            <Text style={styles.optionText}>{method.label}</Text>
          </Pressable>
        ))}
      </PickerModal>
    </Screen>
  );
}

function Toggle({
  label,
  value,
  onChange,
  colors,
  styles,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.toggle}>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.green, false: colors.line }} />
      <Text style={styles.toggleLabel}>{label}</Text>
    </View>
  );
}

function PickerModal({
  visible,
  title,
  query,
  onQuery,
  onClose,
  children,
  colors,
  styles,
}: {
  visible: boolean;
  title: string;
  query: string;
  onQuery: (value: string) => void;
  onClose: () => void;
  children: ReactNode;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Pressable onPress={onClose}><Text style={styles.modalClose}>إغلاق</Text></Pressable>
            <Text style={styles.modalTitle}>{title}</Text>
          </View>
          <TextInput
            value={query}
            onChangeText={onQuery}
            placeholder="بحث…"
            placeholderTextColor={colors.muted}
            style={styles.search}
          />
          <ScrollView style={styles.modalList}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 10 },
  wrap: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  subLabel: { ...rtl, color: colors.muted, fontSize: 13, marginTop: 4, fontFamily: fonts.body },
  message: { ...rtl, color: colors.muted, fontFamily: fonts.body },
  toggle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 6 },
  toggleLabel: { ...rtl, flex: 1, color: colors.ink, fontSize: 15, fontFamily: fonts.body },
  hint: { ...rtl, color: colors.muted, lineHeight: 22, fontSize: 13, fontFamily: fonts.body },
  about: { ...rtl, color: colors.ink, fontSize: 15, fontFamily: fonts.body },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(13,40,24,0.45)" },
  modalSheet: {
    maxHeight: "78%",
    backgroundColor: colors.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  modalTitle: { color: colors.greenDeep, fontSize: 18, fontWeight: "700", fontFamily: fonts.display },
  modalClose: { color: colors.green, fontWeight: "700", fontFamily: fonts.body },
  search: {
    ...rtl,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.ink,
    marginBottom: 8,
    fontFamily: fonts.body,
  },
  modalList: { maxHeight: 420 },
  option: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  optionText: { ...rtl, fontSize: 16, color: colors.ink, fontFamily: fonts.body },
});
