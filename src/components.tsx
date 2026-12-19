import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "./context";
import { fonts, rtl } from "./theme";

export function Screen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.greenDeep }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text> : null}
      </View>
      {children}
    </SafeAreaView>
  );
}

export function Choice({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: colors.line, backgroundColor: colors.card },
        active && { backgroundColor: colors.green, borderColor: colors.green },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.chipText, { color: active ? colors.onGreen : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function SectionLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text style={[styles.section, { color: colors.greenDeep }]}>{children}</Text>;
}

export function SettingRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingRow,
        { backgroundColor: colors.card, borderColor: colors.line },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.settingChevron, { color: colors.gold }]}>‹</Text>
      <View style={styles.settingText}>
        <Text style={[styles.settingLabel, { color: colors.muted }]}>{label}</Text>
        <Text style={[styles.settingValue, { color: colors.ink }]}>{value}</Text>
      </View>
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.green },
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, { color: colors.onGreen }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  title: {
    ...rtl,
    fontSize: 28,
    fontFamily: fonts.bold,
    lineHeight: 42,
    includeFontPadding: true,
  },
  subtitle: {
    ...rtl,
    marginTop: 4,
    fontSize: 14,
    fontFamily: fonts.body,
    lineHeight: 24,
    includeFontPadding: true,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 14, fontFamily: fonts.body },
  section: {
    ...rtl,
    marginTop: 8,
    fontSize: 16,
    fontFamily: fonts.bold,
    lineHeight: 28,
    includeFontPadding: true,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  settingText: { flex: 1 },
  settingLabel: { ...rtl, fontSize: 13, fontFamily: fonts.body },
  settingValue: { ...rtl, fontSize: 16, fontWeight: "600", fontFamily: fonts.body, marginTop: 2 },
  settingChevron: { fontSize: 22, lineHeight: 24 },
  button: { borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { fontSize: 16, fontWeight: "700", fontFamily: fonts.body },
  pressed: { opacity: 0.82 },
});
