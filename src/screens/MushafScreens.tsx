import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  I18nManager,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as ScreenOrientation from "expo-screen-orientation";
import { Choice, Screen } from "../components";
import { normalizeArabic, toWesternDigits } from "../arabic";
import { useApp, useTheme } from "../context";
import { arabicNumber, dayKey } from "../format";
import { MushafSheet } from "../MushafSheet";
import { openMushaf } from "../navigationRef";
import {
  hizbEntries,
  hizbForPage,
  juzEntries,
  juzTitle,
  mushafPage,
  pageCount,
  searchQuranPages,
  surahForPage,
  surahs,
} from "../quran";
import { fonts, mushafPalettes, rtl, type ThemeColors } from "../theme";
import type { BookmarkTag, MushafTheme, MushafWeight } from "../types";
import type { RootStackParamList } from "../navigation";

const pages = Array.from({ length: pageCount }, (_, index) => index + 1);
const viewabilityConfig = { itemVisiblePercentThreshold: 80 };
const KEEP_AWAKE_TAG = "mihrab-mushaf-reader";
const mushafThemeOrder: MushafTheme[] = ["paper", "sepia", "night"];
const mushafThemeLabels: Record<MushafTheme, string> = {
  paper: "ورقي",
  sepia: "دافئ",
  night: "ليلي",
};
const mushafWeightOrder: MushafWeight[] = ["normal", "medium", "bold"];
const mushafWeightLabels: Record<MushafWeight, string> = {
  normal: "عادي",
  medium: "أوضح",
  bold: "عريض",
};
const zoomLevels = [1, 1.35, 1.7] as const;

const bookmarkTagMeta: Record<BookmarkTag, { label: string; color: string }> = {
  reading: { label: "قراءة", color: "#1b6b46" },
  hifz: { label: "حفظ", color: "#b38327" },
  reflect: { label: "تدبّر", color: "#2b6294" },
};
const bookmarkTagOrder: BookmarkTag[] = ["reading", "hifz", "reflect"];
const khatmahDayOptions = [15, 30, 60] as const;

type IndexTab = "surahs" | "juz" | "verses" | "bookmarks";
type DivisionMode = "juz" | "hizb";

function daysSince(isoDay: string): number {
  const start = new Date(`${isoDay}T00:00:00`).getTime();
  if (!Number.isFinite(start)) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(0, Math.floor((today - start) / 86_400_000));
}

export function SurahListScreen() {
  const { settings, updateSettings } = useApp();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState("");
  const [verseQuery, setVerseQuery] = useState("");
  const [tab, setTab] = useState<IndexTab>("surahs");
  const [divisionMode, setDivisionMode] = useState<DivisionMode>("juz");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState("");
  const [khatmahOpen, setKhatmahOpen] = useState(false);

  const needle = normalizeArabic(query);
  const filtered = useMemo(() => {
    if (!needle) return surahs;
    return surahs.filter(
      (surah) =>
        normalizeArabic(surah.name).includes(needle) ||
        String(surah.number) === needle,
    );
  }, [needle]);

  const verseHits = useMemo(() => searchQuranPages(verseQuery, 50), [verseQuery]);

  const openJump = () => {
    const page = Number(toWesternDigits(jumpValue).trim());
    if (!Number.isFinite(page) || page < 1 || page > pageCount) return;
    setJumpOpen(false);
    setJumpValue("");
    openMushaf(Math.floor(page));
  };

  const removeBookmark = (pageToRemove: number) => {
    const nextNotes = { ...(settings.bookmarkNotes ?? {}) };
    delete nextNotes[String(pageToRemove)];
    updateSettings({
      bookmarks: settings.bookmarks.filter((item) => item !== pageToRemove),
      bookmarkNotes: nextNotes,
    });
  };

  const khatmah = settings.khatmah ?? null;
  const khatmahStats = useMemo(() => {
    if (!khatmah) return null;
    const totalRemaining = Math.max(1, pageCount - khatmah.startPage + 1);
    const pagesPerDay = Math.max(1, Math.ceil(totalRemaining / khatmah.days));
    const elapsedDays = daysSince(khatmah.startedAt);
    const expectedPage = Math.min(pageCount, khatmah.startPage + (elapsedDays + 1) * pagesPerDay - 1);
    const completedPages = Math.max(0, Math.min(totalRemaining, settings.lastPage - khatmah.startPage + 1));
    const percent = Math.min(100, Math.round((completedPages / totalRemaining) * 100));
    const behind = Math.max(0, expectedPage - settings.lastPage);
    return { pagesPerDay, expectedPage, percent, behind };
  }, [khatmah, settings.lastPage]);

  const startKhatmah = (days: number) => {
    updateSettings({
      khatmah: {
        days,
        startPage: settings.lastPage,
        startedAt: dayKey(new Date()),
      },
    });
    setKhatmahOpen(false);
  };

  return (
    <Screen title="المصحف الشريف" subtitle={`آخر قراءة: صفحة ${arabicNumber(settings.lastPage)} · ${surahForPage(settings.lastPage).name}`}>
      <View style={styles.khatmahCard}>
        {khatmah && khatmahStats ? (
          <>
            <View style={styles.khatmahTop}>
              <Pressable onPress={() => updateSettings({ khatmah: null })}>
                <Text style={styles.khatmahReset}>إنهاء</Text>
              </Pressable>
              <Text style={styles.khatmahTitle}>
                {`الختمة (${arabicNumber(khatmah.days)} يومًا) · ${arabicNumber(khatmahStats.percent)}٪`}
              </Text>
            </View>
            <View style={styles.khatmahTrack}>
              <View style={[styles.khatmahFill, { width: `${khatmahStats.percent}%` }]} />
            </View>
            <View style={styles.khatmahBottom}>
              <Pressable onPress={() => openMushaf(settings.lastPage)}>
                <Text style={styles.khatmahAction}>متابعة القراءة</Text>
              </Pressable>
              <Text style={styles.khatmahMeta}>
                {khatmahStats.behind > 0
                  ? `ورد اليوم: ${arabicNumber(khatmahStats.pagesPerDay)} ص (حتى ص ${arabicNumber(khatmahStats.expectedPage)})`
                  : `أنجزت ورد اليوم · الهدف: ${arabicNumber(khatmahStats.pagesPerDay)} ص/يوم`}
              </Text>
            </View>
          </>
        ) : (
          <View style={styles.khatmahEmpty}>
            <Pressable onPress={() => setKhatmahOpen(true)} style={styles.khatmahStartBtn}>
              <Text style={styles.khatmahStartText}>ابدأ ختمة</Text>
            </Pressable>
            <Text style={styles.khatmahMeta}>خطّة ورد يومي من صفحتك الحالية</Text>
          </View>
        )}
      </View>

      <View style={styles.tabs}>
        <Choice label="السور" active={tab === "surahs"} onPress={() => setTab("surahs")} />
        <Choice label="الأجزاء" active={tab === "juz"} onPress={() => setTab("juz")} />
        <Choice label="الآيات" active={tab === "verses"} onPress={() => setTab("verses")} />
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

      {tab === "juz" && (
        <View style={styles.divisionRow}>
          <Choice label="الأجزاء (٣٠)" active={divisionMode === "juz"} onPress={() => setDivisionMode("juz")} />
          <Choice label="الأحزاب (٦٠)" active={divisionMode === "hizb"} onPress={() => setDivisionMode("hizb")} />
        </View>
      )}

      {tab === "verses" && (
        <TextInput
          value={verseQuery}
          onChangeText={setVerseQuery}
          placeholder="ابحث بكلمة أو جزء من آية…"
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
                {item.revelationType === "Meccan" ? "مكية" : "مدنية"} · {arabicNumber(item.verses)}{" "}
                {item.verses >= 3 && item.verses <= 10 ? "آيات" : "آية"} · صفحة{" "}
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

      {tab === "juz" && divisionMode === "juz" && (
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

      {tab === "juz" && divisionMode === "hizb" && (
        <FlatList
          data={hizbEntries}
          keyExtractor={(item) => String(item.number)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [styles.surah, pressed && styles.pressed]} onPress={() => openMushaf(item.page)}>
              <Text style={styles.meta}>
                الجزء {arabicNumber(item.juzNumber)} · صفحة {arabicNumber(item.page)}
              </Text>
              <Text style={styles.surahName}>{`الحزب ${arabicNumber(item.number)}`}</Text>
            </Pressable>
          )}
        />
      )}

      {tab === "verses" && (
        <FlatList
          data={verseHits}
          keyExtractor={(item) => String(item.page)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {normalizeArabic(verseQuery).length < 2
                ? "اكتب كلمتين أو حرفين على الأقل للبحث في آيات المصحف."
                : "لا توجد نتائج مطابقة."}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable style={({ pressed }) => [styles.verseHit, pressed && styles.pressed]} onPress={() => openMushaf(item.page)}>
              <Text style={styles.verseSnippet} numberOfLines={2}>{item.snippet}</Text>
              <Text style={styles.meta}>
                {item.surahName} · {item.juz} · صفحة {arabicNumber(item.page)}
              </Text>
            </Pressable>
          )}
        />
      )}

      {tab === "bookmarks" && (
        <FlatList
          data={[...settings.bookmarks].sort((a, b) => a - b)}
          keyExtractor={(item) => String(item)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>لا محفوظات بعد. احفظ صفحة من القارئ مع علامة لونية وملاحظة.</Text>}
          renderItem={({ item }) => {
            const surah = surahForPage(item);
            const meta = settings.bookmarkNotes?.[String(item)];
            const tagInfo = bookmarkTagMeta[meta?.tag ?? "reading"];
            return (
              <View style={styles.bookmarkRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => removeBookmark(item)}
                  style={({ pressed }) => [styles.removeBookmark, pressed && styles.pressed]}
                >
                  <Text style={styles.removeBookmarkText}>حذف</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.bookmarkMain, pressed && styles.pressed]}
                  onPress={() => openMushaf(item)}
                >
                  <View style={styles.bookmarkTitleRow}>
                    <View style={[styles.tagPill, { backgroundColor: tagInfo.color }]}>
                      <Text style={styles.tagPillText}>{tagInfo.label}</Text>
                    </View>
                    <Text style={styles.surahName}>صفحة {arabicNumber(item)}</Text>
                  </View>
                  <Text style={styles.meta}>
                    {`${surah.name} · ${juzTitle(item)} · الحزب ${arabicNumber(hizbForPage(item))}`}
                  </Text>
                  {meta?.note ? <Text style={styles.bookmarkNote} numberOfLines={2}>{meta.note}</Text> : null}
                </Pressable>
              </View>
            );
          }}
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

      <Modal visible={khatmahOpen} transparent animationType="fade" onRequestClose={() => setKhatmahOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>اختر مدة الختمة</Text>
            <Text style={styles.meta}>
              {`تبدأ من صفحتك الحالية (صفحة ${arabicNumber(settings.lastPage)})`}
            </Text>
            <View style={styles.khatmahChoices}>
              {khatmahDayOptions.map((days) => {
                const perDay = Math.max(1, Math.ceil((pageCount - settings.lastPage + 1) / days));
                return (
                  <Pressable
                    key={days}
                    onPress={() => startKhatmah(days)}
                    style={({ pressed }) => [styles.khatmahOption, pressed && styles.pressed]}
                  >
                    <Text style={styles.modalGo}>{`${arabicNumber(days)} يومًا`}</Text>
                    <Text style={styles.meta}>{`~${arabicNumber(perDay)} صفحة/يوم`}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable onPress={() => setKhatmahOpen(false)} style={styles.modalCancelRow}>
              <Text style={styles.modalClose}>إلغاء</Text>
            </Pressable>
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
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const mushafTheme: MushafTheme = settings.mushafTheme ?? "paper";
  const mushafWeight: MushafWeight = settings.mushafWeight ?? "medium";
  const palette = mushafPalettes[mushafTheme];

  const cycleMushafTheme = () => {
    const next = mushafThemeOrder[(mushafThemeOrder.indexOf(mushafTheme) + 1) % mushafThemeOrder.length];
    updateSettings({ mushafTheme: next });
  };
  const cycleMushafWeight = () => {
    const next = mushafWeightOrder[(mushafWeightOrder.indexOf(mushafWeight) + 1) % mushafWeightOrder.length];
    updateSettings({ mushafWeight: next });
  };

  const { width, height } = useWindowDimensions();
  const [pagerSize, setPagerSize] = useState({ width: 0, height: 0 });
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [trackWidth, setTrackWidth] = useState(1);
  const listRef = useRef<FlatList<number>>(null);
  const [page, setPage] = useState(initialPage);
  const [bookmarkModalOpen, setBookmarkModalOpen] = useState(false);
  const [draftTag, setDraftTag] = useState<BookmarkTag>("reading");
  const [draftNote, setDraftNote] = useState("");
  const [textModalOpen, setTextModalOpen] = useState(false);

  const bookmarked = settings.bookmarks.includes(page);
  const pageRef = useRef(page);
  const resizeLockRef = useRef(false);
  const zoom = zoomLevels[zoomIndex];

  const pageWidth = pagerSize.width > 0 ? pagerSize.width : width;
  const pagerHeight = pagerSize.height;
  const landscape = width > height;

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: { item?: number }[] }) => {
    if (resizeLockRef.current) return;
    const next = viewableItems[0]?.item;
    if (typeof next !== "number" || next === pageRef.current) return;
    pageRef.current = next;
    setPage(next);
    updateSettings({ lastPage: next });
  }, [updateSettings]);

  const jumpToPage = useCallback((target: number) => {
    const clamped = Math.min(pageCount, Math.max(1, Math.round(target)));
    pageRef.current = clamped;
    setPage(clamped);
    updateSettings({ lastPage: clamped });
    listRef.current?.scrollToOffset({ offset: (clamped - 1) * pageWidth, animated: false });
  }, [pageWidth, updateSettings]);

  useEffect(() => {
    updateSettings({ lastPage: initialPage });
  }, [initialPage, updateSettings]);

  // Re-align the pager strictly to the current page whenever pager width changes (e.g. rotation / safe area insets).
  useEffect(() => {
    if (pagerSize.width <= 0) return;
    resizeLockRef.current = true;
    const targetOffset = (pageRef.current - 1) * pagerSize.width;
    const immediate = requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: targetOffset, animated: false });
    });
    const unlock = setTimeout(() => {
      resizeLockRef.current = false;
    }, 180);
    return () => {
      cancelAnimationFrame(immediate);
      clearTimeout(unlock);
    };
  }, [pagerSize.width, landscape]);

  useEffect(() => {
    void ScreenOrientation.unlockAsync().catch(() => undefined);
    if (Platform.OS !== "web") {
      void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    }
    return () => {
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined);
      if (Platform.OS !== "web") {
        void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
      }
    };
  }, []);

  const openBookmarkEditor = () => {
    const existing = settings.bookmarkNotes?.[String(page)];
    setDraftTag(existing?.tag ?? "reading");
    setDraftNote(existing?.note ?? "");
    setBookmarkModalOpen(true);
  };

  const saveBookmark = () => {
    const nextBookmarks = bookmarked
      ? settings.bookmarks
      : [...settings.bookmarks, page].sort((a, b) => a - b);
    const trimmed = draftNote.trim();
    updateSettings({
      bookmarks: nextBookmarks,
      bookmarkNotes: {
        ...(settings.bookmarkNotes ?? {}),
        [String(page)]: { tag: draftTag, note: trimmed || undefined },
      },
    });
    setBookmarkModalOpen(false);
  };

  const deleteBookmark = () => {
    const nextNotes = { ...(settings.bookmarkNotes ?? {}) };
    delete nextNotes[String(page)];
    updateSettings({
      bookmarks: settings.bookmarks.filter((item) => item !== page),
      bookmarkNotes: nextNotes,
    });
    setBookmarkModalOpen(false);
  };

  const baseWidth = landscape
    ? Math.min(Math.max(240, pageWidth - 12), 820)
    : Math.min(pageWidth - 4, 680);
  const sheetWidth = Math.round(baseWidth * zoom);
  // Portrait fits the full page cleanly. Landscape keeps a readable aspect ratio and scrolls vertically.
  const sheetHeight = landscape
    ? Math.max(pagerHeight - 8, Math.round(sheetWidth * 1.42))
    : Math.round(Math.min(pagerHeight - 4, baseWidth * 2.05) * zoom);
  const needsScroll = landscape || zoom > 1;
  const progressRatio = (page - 1) / Math.max(1, pageCount - 1);
  const currentSurah = surahForPage(page);
  const pageLines = useMemo(() => mushafPage(page).filter((line) => line.text.trim().length > 0), [page]);

  const handleScrub = (locationX: number) => {
    // RTL track: right side = page 1, left side = page 604.
    const ratio = 1 - Math.min(1, Math.max(0, locationX / trackWidth));
    jumpToPage(1 + ratio * (pageCount - 1));
  };

  const shareText = async (text: string) => {
    try {
      await Share.share({
        message: `${text}\n— ${currentSurah.name} (صفحة ${arabicNumber(page)})`,
      });
    } catch {
      // User dismissed share sheet.
    }
  };

  return (
    <SafeAreaView style={[styles.reader, { backgroundColor: palette.paper }]} edges={["top", "bottom", "left", "right"]}>
      <FlatList
        ref={listRef}
        style={styles.pager}
        onLayout={({ nativeEvent }) => {
          const nextW = Math.round(nativeEvent.layout.width);
          const nextH = Math.round(nativeEvent.layout.height);
          setPagerSize((prev) => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }));
        }}
        data={pages}
        horizontal
        inverted={!I18nManager.isRTL}
        pagingEnabled
        snapToInterval={pageWidth}
        snapToAlignment="start"
        disableIntervalMomentum
        decelerationRate="fast"
        scrollEnabled={zoom === 1}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialPage - 1}
        getItemLayout={(_, index) => ({ length: pageWidth, offset: pageWidth * index, index })}
        keyExtractor={(item) => String(item)}
        extraData={`${pageWidth}-${landscape}-${mushafTheme}-${mushafWeight}-${zoom}`}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.index * pageWidth, animated: false });
        }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        windowSize={5}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        renderItem={({ item }) => (
          <View style={[styles.pageSlot, { width: pageWidth, height: pagerHeight }]}>
            {pagerHeight > 72 && sheetHeight > 72 && needsScroll ? (
              <ScrollView
                style={{ width: pageWidth, height: pagerHeight }}
                contentContainerStyle={[styles.scrollPageContent, { minHeight: pagerHeight }]}
                showsVerticalScrollIndicator={false}
              >
                <ScrollView
                  horizontal
                  scrollEnabled={zoom > 1}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={[styles.horizontalZoomContent, { minWidth: pageWidth }]}
                >
                  <Pressable onPress={() => setToolbarVisible((value) => !value)}>
                    <MushafSheet
                      page={item}
                      width={sheetWidth}
                      height={sheetHeight}
                      theme={mushafTheme}
                      weight={mushafWeight}
                    />
                  </Pressable>
                </ScrollView>
              </ScrollView>
            ) : pagerHeight > 72 && sheetHeight > 72 ? (
              <Pressable onPress={() => setToolbarVisible((value) => !value)}>
                <MushafSheet
                  page={item}
                  width={sheetWidth}
                  height={sheetHeight}
                  theme={mushafTheme}
                  weight={mushafWeight}
                />
              </Pressable>
            ) : null}
          </View>
        )}
      />

      {toolbarVisible ? (
        <View
          style={[
            styles.floatingToolbar,
            { backgroundColor: palette.paper, borderTopColor: palette.gold },
          ]}
        >
          <View style={styles.scrubberHeader}>
            <Text style={[styles.scrubberMeta, { color: palette.ink }]} numberOfLines={1}>
              {`${currentSurah.name} · ${juzTitle(page)} · الحزب ${arabicNumber(hizbForPage(page))}`}
            </Text>
            <Text
              accessibilityLabel={`صفحة ${arabicNumber(page)} من ${arabicNumber(pageCount)}`}
              accessibilityHint="اسحب يمينًا للصفحة التالية ويسارًا للسابقة"
              accessibilityRole="adjustable"
              accessibilityActions={[{ name: "increment", label: "الصفحة التالية" }, { name: "decrement", label: "الصفحة السابقة" }]}
              onAccessibilityAction={({ nativeEvent }) => {
                const next = page + (nativeEvent.actionName === "increment" ? 1 : -1);
                if (next >= 1 && next <= pageCount) jumpToPage(next);
              }}
              style={[styles.pageNumber, { color: palette.ink }]}
            >
              {`${arabicNumber(page)} / ${arabicNumber(pageCount)}`}
            </Text>
          </View>
          <View
            accessibilityRole="adjustable"
            accessibilityLabel="شريط التنقل بين الصفحات"
            onLayout={({ nativeEvent }) => setTrackWidth(Math.max(1, nativeEvent.layout.width))}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={({ nativeEvent }) => handleScrub(nativeEvent.locationX)}
            onResponderMove={({ nativeEvent }) => handleScrub(nativeEvent.locationX)}
            style={styles.scrubberTouch}
          >
            <View style={[styles.scrubberTrack, { backgroundColor: palette.surahFill }]}>
              <View
                style={[
                  styles.scrubberFill,
                  {
                    backgroundColor: palette.frame,
                    width: `${Math.round(progressRatio * 1000) / 10}%`,
                  },
                ]}
              />
            </View>
          </View>
          <View style={styles.toolbarRow}>
            <Pressable accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.toolbarButton}>
              <Text style={[styles.tool, { color: palette.frame }]}>رجوع</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={cycleMushafTheme} style={styles.toolbarButton}>
              <Text style={[styles.tool, { color: palette.frame }]}>{mushafThemeLabels[mushafTheme]}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={cycleMushafWeight} style={styles.toolbarButton}>
              <Text style={[styles.tool, { color: palette.frame }]}>{mushafWeightLabels[mushafWeight]}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setZoomIndex((index) => (index + 1) % zoomLevels.length)}
              style={styles.toolbarButton}
            >
              <Text style={[styles.tool, { color: palette.frame }]}>{`${arabicNumber(zoom)}×`}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setTextModalOpen(true)} style={styles.toolbarButton}>
              <Text style={[styles.tool, { color: palette.frame }]}>مشاركة</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: bookmarked }}
              style={styles.toolbarButton}
              onPress={openBookmarkEditor}
            >
              <Text style={[styles.tool, { color: bookmarked ? palette.gold : palette.frame }]}>
                {bookmarked ? "محفوظة" : "حفظ"}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal visible={bookmarkModalOpen} transparent animationType="fade" onRequestClose={() => setBookmarkModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>{`فاصل صفحة ${arabicNumber(page)}`}</Text>
            <View style={styles.tagChoices}>
              {bookmarkTagOrder.map((tag) => {
                const info = bookmarkTagMeta[tag];
                const active = draftTag === tag;
                return (
                  <Pressable
                    key={tag}
                    onPress={() => setDraftTag(tag)}
                    style={[
                      styles.tagChoice,
                      { borderColor: info.color },
                      active && { backgroundColor: info.color },
                    ]}
                  >
                    <Text style={[styles.tagChoiceText, { color: active ? "#ffffff" : info.color }]}>
                      {info.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={draftNote}
              onChangeText={setDraftNote}
              placeholder="ملاحظة قصيرة (اختياري)…"
              placeholderTextColor={colors.muted}
              style={styles.search}
            />
            <View style={styles.modalActions}>
              {bookmarked ? (
                <Pressable onPress={deleteBookmark}><Text style={styles.removeBookmarkText}>حذف</Text></Pressable>
              ) : (
                <Pressable onPress={() => setBookmarkModalOpen(false)}><Text style={styles.modalClose}>إلغاء</Text></Pressable>
              )}
              <Pressable onPress={saveBookmark}><Text style={styles.modalGo}>حفظ</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={textModalOpen} transparent animationType="slide" onRequestClose={() => setTextModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, styles.textModalSheet]}>
            <Text style={styles.modalTitle}>{`${currentSurah.name} · صفحة ${arabicNumber(page)}`}</Text>
            <Text style={styles.meta}>اضغط على أي سطر لمشاركته أو شارك الصفحة كاملة</Text>
            <ScrollView style={styles.textScroll} contentContainerStyle={styles.textScrollContent}>
              {pageLines.map((line, index) => (
                <Pressable
                  key={index}
                  onPress={() => void shareText(line.text)}
                  style={({ pressed }) => [styles.textLineItem, pressed && styles.pressed]}
                >
                  <Text style={styles.textLineValue}>{line.text}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setTextModalOpen(false)}><Text style={styles.modalClose}>إغلاق</Text></Pressable>
              <Pressable onPress={() => void shareText(pageLines.map((line) => line.text).join("\n"))}>
                <Text style={styles.modalGo}>مشاركة الصفحة</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  khatmahCard: {
    marginHorizontal: 20,
    marginBottom: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  khatmahTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  khatmahTitle: { ...rtl, color: colors.greenDeep, fontSize: 14, fontWeight: "700", fontFamily: fonts.body },
  khatmahReset: { color: colors.danger, fontSize: 12, fontWeight: "600", fontFamily: fonts.body },
  khatmahTrack: { height: 6, borderRadius: 999, backgroundColor: colors.line, overflow: "hidden" },
  khatmahFill: { height: 6, borderRadius: 999, backgroundColor: colors.green },
  khatmahBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  khatmahAction: { color: colors.green, fontSize: 13, fontWeight: "700", fontFamily: fonts.body },
  khatmahMeta: { ...rtl, color: colors.muted, fontSize: 12, fontFamily: fonts.body, flexShrink: 1 },
  khatmahEmpty: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  khatmahStartBtn: { backgroundColor: colors.green, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  khatmahStartText: { color: colors.onGreen, fontSize: 13, fontWeight: "700", fontFamily: fonts.body },
  khatmahChoices: { gap: 8, marginTop: 4 },
  khatmahOption: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  tabs: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, paddingHorizontal: 20, marginBottom: 8 },
  divisionRow: { flexDirection: "row-reverse", gap: 8, paddingHorizontal: 20, marginBottom: 8 },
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
  verseHit: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 6,
  },
  verseSnippet: { ...rtl, fontSize: 17, lineHeight: 30, color: colors.ink, fontFamily: fonts.body },
  bookmarkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 12,
  },
  bookmarkMain: { flex: 1, alignItems: "flex-end", gap: 4 },
  bookmarkTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  bookmarkNote: { ...rtl, color: colors.ink, fontSize: 13, fontFamily: fonts.body },
  tagPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  tagPillText: { color: "#ffffff", fontSize: 11, fontWeight: "700", fontFamily: fonts.body },
  tagChoices: { flexDirection: "row-reverse", gap: 8 },
  tagChoice: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 8, alignItems: "center" },
  tagChoiceText: { fontSize: 14, fontWeight: "700", fontFamily: fonts.body },
  removeBookmark: { paddingHorizontal: 10, paddingVertical: 6 },
  removeBookmarkText: { color: colors.danger, fontSize: 13, fontWeight: "600", fontFamily: fonts.body },
  empty: { ...rtl, color: colors.muted, paddingVertical: 24, fontFamily: fonts.body },
  reader: { flex: 1, backgroundColor: colors.card },
  floatingToolbar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 4,
  },
  scrubberHeader: {
    direction: "ltr",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  scrubberMeta: { fontSize: 12, fontFamily: fonts.body, flexShrink: 1 },
  scrubberTouch: { paddingVertical: 8 },
  scrubberTrack: { height: 6, borderRadius: 999, overflow: "hidden", alignItems: "flex-end" },
  scrubberFill: { height: 6, borderRadius: 999 },
  toolbarRow: { direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  toolbarButton: { flex: 1, minHeight: 38, justifyContent: "center", alignItems: "center" },
  pageNumber: { fontSize: 13, fontWeight: "700", fontFamily: fonts.body },
  tool: { fontSize: 13, fontWeight: "600", fontFamily: fonts.body },
  pager: { flex: 1 },
  pageSlot: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  scrollPageContent: { alignItems: "center", justifyContent: "center", paddingBottom: 110 },
  horizontalZoomContent: { alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.85 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(13,40,24,0.45)", justifyContent: "center", padding: 20 },
  modalSheet: { backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 10 },
  textModalSheet: { maxHeight: "78%" },
  textScroll: { maxHeight: 340 },
  textScrollContent: { gap: 6 },
  textLineItem: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, paddingVertical: 8 },
  textLineValue: { ...rtl, fontSize: 16, lineHeight: 28, color: colors.ink, fontFamily: fonts.body },
  modalTitle: { ...rtl, color: colors.greenDeep, fontWeight: "700", fontSize: 16, fontFamily: fonts.display },
  modalActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  modalCancelRow: { alignItems: "center", paddingTop: 4 },
  modalClose: { color: colors.muted, fontWeight: "600", fontFamily: fonts.body },
  modalGo: { color: colors.green, fontWeight: "700", fontFamily: fonts.body },
});
