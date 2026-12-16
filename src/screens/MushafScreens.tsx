import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  I18nManager,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as ScreenOrientation from "expo-screen-orientation";
import { Choice, Screen } from "../components";
import { useApp } from "../context";
import { arabicNumber } from "../format";
import { MushafSheet } from "../MushafSheet";
import { openMushaf } from "../navigationRef";
import { juzEntries, pageCount, surahs } from "../quran";
import { colors, fonts, rtl } from "../theme";
import type { RootStackParamList } from "../navigation";

const pages = Array.from({ length: pageCount }, (_, index) => index + 1);
const viewabilityConfig = { itemVisiblePercentThreshold: 80 };

type IndexTab = "surahs" | "juz" | "bookmarks";

export function SurahListScreen() {
  const { settings } = useApp();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<IndexTab>("surahs");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState("");

  const needle = query.trim();
  const filtered = useMemo(() => {
    if (!needle) return surahs;
    return surahs.filter(
      (surah) => surah.name.includes(needle) || String(surah.number) === needle,
    );
  }, [needle]);

  const openJump = () => {
    const page = Number(jumpValue);
    if (!Number.isFinite(page) || page < 1 || page > pageCount) return;
    setJumpOpen(false);
    setJumpValue("");
    openMushaf(Math.floor(page));
  };

  return (
    <Screen title="المصحف الشريف" subtitle={`آخر قراءة: صفحة ${arabicNumber(settings.lastPage)}`}>
      <View style={styles.tabs}>
        <Choice label="السور" active={tab === "surahs"} onPress={() => setTab("surahs")} />
        <Choice label="الأجزاء" active={tab === "juz"} onPress={() => setTab("juz")} />
        <Choice label="المحفوظات" active={tab === "bookmarks"} onPress={() => setTab("bookmarks")} />
      </View>

      {tab === "surahs" && (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="ابحث باسم السورة أو رقمها"
          placeholderTextColor={colors.muted}
          style={styles.search}
        />
      )}

      <Pressable style={styles.jumpButton} onPress={() => setJumpOpen(true)}>
        <Text style={styles.jumpText}>انتقل إلى صفحة…</Text>
      </Pressable>

      {tab === "surahs" && (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.number)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [styles.surah, pressed && styles.pressed]} onPress={() => openMushaf(item.page)}>
              <Text style={styles.meta}>
                {item.revelationType === "Meccan" ? "مكية" : "مدنية"} · {arabicNumber(item.verses)} آية · صفحة{" "}
                {arabicNumber(item.page)}
              </Text>
              <View style={styles.surahTitle}>
                <Text style={styles.surahName}>{item.name}</Text>
                <Text style={styles.surahNumber}>{arabicNumber(item.number)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}

      {tab === "juz" && (
        <FlatList
          data={juzEntries}
          keyExtractor={(item) => String(item.number)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [styles.surah, pressed && styles.pressed]} onPress={() => openMushaf(item.page)}>
              <Text style={styles.meta}>من صفحة {arabicNumber(item.page)}</Text>
              <Text style={styles.surahName}>{item.name}</Text>
            </Pressable>
          )}
        />
      )}

      {tab === "bookmarks" && (
        <FlatList
          data={[...settings.bookmarks].sort((a, b) => a - b)}
          keyExtractor={(item) => String(item)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>لا محفوظات بعد. احفظ صفحة من القارئ.</Text>}
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [styles.surah, pressed && styles.pressed]} onPress={() => openMushaf(item)}>
              <Text style={styles.surahName}>صفحة {arabicNumber(item)}</Text>
            </Pressable>
          )}
        />
      )}

      <Modal visible={jumpOpen} transparent animationType="fade" onRequestClose={() => setJumpOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>رقم الصفحة (١–٦٠٤)</Text>
            <TextInput
              value={jumpValue}
              onChangeText={setJumpValue}
              keyboardType="number-pad"
              placeholder="مثلاً ١٤٢"
              placeholderTextColor={colors.muted}
              style={styles.search}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setJumpOpen(false)}><Text style={styles.modalClose}>إلغاء</Text></Pressable>
              <Pressable onPress={openJump}><Text style={styles.modalGo}>انتقال</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

export function MushafPageScreen() {
  const route = useRoute<RouteProp<RootStackParamList, "Reader">>();
  const initialPage = Math.min(pageCount, Math.max(1, route.params.page));
  return <MushafReader key={initialPage} initialPage={initialPage} />;
}

function MushafReader({ initialPage }: { initialPage: number }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { settings, updateSettings } = useApp();
  const { width, height } = useWindowDimensions();
  const [pagerHeight, setPagerHeight] = useState(0);
  const listRef = useRef<FlatList<number>>(null);
  const [page, setPage] = useState(initialPage);
  const bookmarked = settings.bookmarks.includes(page);
  const pageRef = useRef(page);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item?: number }[] }) => {
    const next = viewableItems[0]?.item;
    if (typeof next !== "number" || next === pageRef.current) return;
    pageRef.current = next;
    setPage(next);
    updateSettings({ lastPage: next });
  }, [updateSettings]);

  useEffect(() => {
    updateSettings({ lastPage: initialPage });
  }, [initialPage, updateSettings]);

  useEffect(() => {
    void ScreenOrientation.unlockAsync().catch(() => undefined);
    return () => {
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined);
    };
  }, []);

  const landscape = width > height;
  // Portrait: tall page. Landscape: fill screen width, then fit height without clipping width.
  const sheetWidth = landscape
    ? Math.max(120, width - 8)
    : Math.min(width - 4, 680);
  const sheetHeight = landscape
    ? Math.min(Math.max(120, pagerHeight - 8), sheetWidth * 1.55)
    : Math.min(pagerHeight - 4, sheetWidth * 2.05);

  return (
    <SafeAreaView style={styles.reader} edges={["top", "bottom", "left", "right"]}>
      <FlatList
        ref={listRef}
        style={styles.pager}
        onLayout={({ nativeEvent }) => setPagerHeight(nativeEvent.layout.height)}
        data={pages}
        horizontal
        inverted={!I18nManager.isRTL}
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialPage - 1}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        keyExtractor={(item) => String(item)}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.index * width, animated: false });
        }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        windowSize={5}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        renderItem={({ item }) => (
          <View style={[styles.pageSlot, { width, height: pagerHeight }]}>
            {sheetHeight > 72 && <MushafSheet page={item} width={sheetWidth} height={sheetHeight} />}
          </View>
        )}
      />
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.toolbarButton}>
          <Text style={styles.tool}>رجوع</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => navigation.popTo("Tabs", { screen: "Mushaf" })} style={styles.toolbarButton}>
          <Text style={styles.tool}>فهرس السور</Text>
        </Pressable>
        <Text
          accessibilityLabel={`صفحة ${arabicNumber(page)} من ${arabicNumber(pageCount)}`}
          accessibilityHint="اسحب يمينًا للصفحة التالية ويسارًا للسابقة"
          accessibilityRole="adjustable"
          accessibilityActions={[{ name: "increment", label: "الصفحة التالية" }, { name: "decrement", label: "الصفحة السابقة" }]}
          onAccessibilityAction={({ nativeEvent }) => {
            const next = page + (nativeEvent.actionName === "increment" ? 1 : -1);
            if (next >= 1 && next <= pageCount) listRef.current?.scrollToIndex({ index: next - 1 });
          }}
          style={styles.pageNumber}
        >
          {arabicNumber(page)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: bookmarked }}
          style={[styles.toolbarButton, styles.bookmarkButton]}
          onPress={() =>
            updateSettings({
              bookmarks: bookmarked
                ? settings.bookmarks.filter((item) => item !== page)
                : [...settings.bookmarks, page].sort((a, b) => a - b),
            })
          }
        >
          <Text style={styles.tool}>{bookmarked ? "محفوظة" : "حفظ الصفحة"}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, paddingHorizontal: 20, marginBottom: 8 },
  search: {
    marginHorizontal: 20,
    marginBottom: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...rtl,
    color: colors.ink,
    fontFamily: fonts.body,
  },
  jumpButton: { paddingHorizontal: 20, paddingBottom: 8 },
  jumpText: { ...rtl, color: colors.green, fontWeight: "700", fontFamily: fonts.body },
  list: { paddingHorizontal: 20, paddingBottom: 24 },
  surah: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 12,
  },
  surahTitle: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  surahName: { fontSize: 20, color: colors.ink, fontFamily: fonts.display },
  surahNumber: { color: colors.gold, fontSize: 16, fontFamily: fonts.body },
  meta: { ...rtl, color: colors.muted, fontSize: 12, fontFamily: fonts.body, flex: 1 },
  empty: { ...rtl, color: colors.muted, paddingVertical: 24, fontFamily: fonts.body },
  reader: { flex: 1, backgroundColor: colors.card },
  toolbar: { direction: "ltr", flexDirection: "row", alignItems: "center", paddingHorizontal: 12, minHeight: 44 },
  toolbarButton: { flex: 1, minHeight: 44, justifyContent: "center", alignItems: "flex-start" },
  bookmarkButton: { alignItems: "flex-end" },
  pageNumber: { color: colors.greenDeep, fontSize: 17, fontWeight: "700", fontFamily: fonts.body },
  tool: { color: colors.green, fontSize: 15, fontWeight: "600", fontFamily: fonts.body },
  pager: { flex: 1 },
  pageSlot: { alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.85 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(13,40,24,0.45)", justifyContent: "center", padding: 24 },
  modalSheet: { backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 10 },
  modalTitle: { ...rtl, color: colors.greenDeep, fontWeight: "700", fontFamily: fonts.display },
  modalActions: { flexDirection: "row", justifyContent: "space-between" },
  modalClose: { color: colors.muted, fontWeight: "600", fontFamily: fonts.body },
  modalGo: { color: colors.green, fontWeight: "700", fontFamily: fonts.body },
});
