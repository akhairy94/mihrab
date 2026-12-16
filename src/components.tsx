import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, fonts, rtl } from "./theme";

export function Screen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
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
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, active && styles.chipOn, pressed && styles.pressed]}>
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.section}>{children}</Text>;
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
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}>
      <Text style={styles.settingChevron}>‹</Text>
      <View style={styles.settingText}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingValue}>{value}</Text>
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
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, disabled && styles.buttonDisabled, pressed && !disabled && styles.pressed]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  title: {
    ...rtl,
    fontSize: 28,
    color: colors.greenDeep,
    fontFamily: fonts.bold,
    lineHeight: 42,
    includeFontPadding: true,
  },
  subtitle: {
    ...rtl,
    marginTop: 4,
    color: colors.muted,
    fontSize: 14,
    fontFamily: fonts.body,
    lineHeight: 24,
    includeFontPadding: true,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { color: colors.ink, fontSize: 14, fontFamily: fonts.body },
  chipTextOn: { color: "#f7f3ea" },
  section: {
    ...rtl,
    marginTop: 8,
    fontSize: 16,
    color: colors.greenDeep,
    fontFamily: fonts.bold,
    lineHeight: 28,
    includeFontPadding: true,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  settingText: { flex: 1 },
  settingLabel: { ...rtl, color: colors.muted, fontSize: 13, fontFamily: fonts.body },
  settingValue: { ...rtl, color: colors.ink, fontSize: 16, fontWeight: "600", fontFamily: fonts.body, marginTop: 2 },
  settingChevron: { color: colors.gold, fontSize: 22, lineHeight: 24 },
  button: { backgroundColor: colors.green, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: "#f7f3ea", fontSize: 16, fontWeight: "700", fontFamily: fonts.body },
  pressed: { opacity: 0.82 },
});
