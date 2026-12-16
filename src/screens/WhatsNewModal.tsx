import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { notesForVersion } from "../changelog";
import { arabicNumber } from "../format";
import { saveSeenVersion } from "../prefs";
import { colors, fonts, rtl } from "../theme";
import { appVersion } from "../updates";

export function WhatsNewModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const version = appVersion();
  const notes = notesForVersion(version);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{`ما الجديد في ${arabicNumber(version)}`}</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {notes.map((note) => (
              <Text key={note} style={styles.note}>{`• ${note}`}</Text>
            ))}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
            onPress={() => {
              void saveSeenVersion(version).then(onClose);
            }}
          >
            <Text style={styles.buttonText}>حسنًا</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(13,40,24,0.55)", justifyContent: "center", padding: 24 },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
    maxHeight: "78%",
  },
  title: {
    ...rtl,
    fontSize: 22,
    color: colors.greenDeep,
    fontFamily: fonts.display,
    lineHeight: 36,
    includeFontPadding: true,
    paddingVertical: 2,
  },
  list: { flexGrow: 0 },
  listContent: { gap: 10, paddingBottom: 4 },
  note: {
    ...rtl,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 30,
    fontFamily: fonts.body,
    includeFontPadding: true,
  },
  button: { marginTop: 4, backgroundColor: colors.green, borderRadius: 12, paddingVertical: 12, alignItems: "center" },
  buttonText: { color: "#f7f3ea", fontFamily: fonts.body, fontSize: 16, lineHeight: 26, includeFontPadding: true },
});
