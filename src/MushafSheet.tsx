import { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Polygon, Rect } from "react-native-svg";
import { getPageGeometry } from "./mushafGeometry";
import { fonts, mushafPalettes } from "./theme";
import { juzTitle, mushafPage, surahForPage } from "./quran";
import type { MushafTheme } from "./types";

const designWidth = 1000;
const lineWidth = 920;

export const MushafSheet = memo(function MushafSheet({
  page,
  width,
  height,
  theme = "paper",
}: {
  page: number;
  width: number;
  height: number;
  theme?: MushafTheme;
}) {
  const palette = mushafPalettes[theme];
  const surah = surahForPage(page);
  const lines = mushafPage(page);
  const opening = page <= 2;
  const { shaped, ayahWidth, ayahTop, ayahBottom } = useMemo(
    () => getPageGeometry(page, lines),
    [page, lines],
  );
  // Keep the text's aspect ratio; only vertical line spacing changes with the viewport.
  const heading = 30;
  const svgHeight = height - heading;
  const designHeight = svgHeight * designWidth / width;
  // Tighter vertical chrome leaves more row height for clearer ayah glyphs.
  const lineTop = opening ? designHeight * 0.16 : 26;
  const row = (designHeight - lineTop * 2) / (opening ? 8 : 15);
  const ayahScale = Math.min(
    opening ? 0.118 : 0.096,
    lineWidth / Math.max(ayahWidth, 1),
    row * 1.02 / Math.max(ayahTop - ayahBottom, 1),
  );

  return (
    <View style={[styles.sheet, { width, height, backgroundColor: palette.paper }]} accessible accessibilityLabel={lines.map((line) => line.text).filter(Boolean).join("\n")}>
      <View style={[styles.heading, { height: heading }]}>
        <Text style={[styles.caption, { color: palette.ink }]} numberOfLines={1}>{surah.name}</Text>
        <Text style={[styles.caption, { color: palette.ink }]} numberOfLines={1}>{juzTitle(page)}</Text>
      </View>
      <Svg width={width} height={svgHeight} viewBox={`0 0 ${designWidth} ${designHeight}`}>
        <Rect x={10} y={10} width={980} height={designHeight - 20} fill="none" stroke={palette.frame} strokeWidth={10} />
        <Rect x={24} y={24} width={952} height={designHeight - 48} fill="none" stroke={palette.gold} strokeWidth={3} />
        {[[12, 12], [988, 12], [12, designHeight - 12], [988, designHeight - 12]].map(([x, y]) =>
          <Polygon key={`${x}-${y}`} points={`${x},${y - 10} ${x + 10},${y} ${x},${y + 10} ${x - 10},${y}`} fill={palette.gold} />,
        )}
        {shaped.map((line, index) => {
          if (!line || (opening && index >= 8)) return null;
          const kind = lines[index].kind;
          const center = lineTop + row * (index + 0.5);
          const scale = kind === "ayah" ? ayahScale : Math.min(
            kind === "surah" ? 0.086 : 0.096,
            lineWidth / Math.max(line.right - line.left, 1),
            row * 0.98 / Math.max(line.top - line.bottom, 1),
          );
          const x = (designWidth - (line.right + line.left) * scale) / 2;
          const baselineOffset = kind === "ayah" ? ayahTop + ayahBottom : line.top + line.bottom;
          const y = center + baselineOffset * scale / 2;
          return (
            <G key={index}>
              {kind === "surah" && (
                <Rect x={40} y={center - row * 0.42} width={lineWidth} height={row * 0.84} rx={8} fill={palette.surahFill} stroke={palette.frame} strokeWidth={2} />
              )}
              <Path d={line.path} transform={`translate(${x} ${y}) scale(${scale} ${-scale})`} fill={kind === "surah" ? palette.frame : palette.ink} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  sheet: {},
  heading: {
    flexDirection: "row",
    direction: "ltr",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 6,
    gap: 8,
  },
  caption: {
    flexShrink: 1,
    writingDirection: "rtl",
    fontSize: 14,
    fontFamily: fonts.body,
    includeFontPadding: true,
  },
});
