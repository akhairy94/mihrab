import { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Polygon, Rect } from "react-native-svg";
import { getPageGeometry } from "./mushafGeometry";
import { fonts, mushafPalettes } from "./theme";
import { juzTitle, mushafPage, surahForPage } from "./quran";
import type { MushafTheme, MushafWeight } from "./types";

const designWidth = 1000;
const lineWidth = 960;

// Stroke widths in glyph coordinate space (~2000 units/em) for crisp dots & diacritics.
const weightStroke: Record<MushafWeight, number> = {
  normal: 0,
  medium: 14,
  bold: 28,
};

export const MushafSheet = memo(function MushafSheet({
  page,
  width,
  height,
  theme = "paper",
  weight = "medium",
}: {
  page: number;
  width: number;
  height: number;
  theme?: MushafTheme;
  weight?: MushafWeight;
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
  const heading = 28;
  const svgHeight = Math.max(80, height - heading);
  const designHeight = svgHeight * designWidth / Math.max(width, 1);
  // Tighter chrome maximizes usable glyph width and row height on phones.
  const lineTop = opening ? designHeight * 0.14 : 20;
  const row = (designHeight - lineTop * 2) / (opening ? 8 : 15);
  const ayahScale = Math.min(
    opening ? 0.125 : 0.104,
    lineWidth / Math.max(ayahWidth, 1),
    row * 1.06 / Math.max(ayahTop - ayahBottom, 1),
  );
  const glyphStroke = weightStroke[weight];

  return (
    <View
      style={[styles.sheet, { width, height, backgroundColor: palette.paper }]}
      accessible
      accessibilityLabel={lines.map((line) => line.text).filter(Boolean).join("\n")}
    >
      <View style={[styles.heading, { height: heading }]}>
        <Text style={[styles.caption, { color: palette.ink }]} numberOfLines={1}>{surah.name}</Text>
        <Text style={[styles.caption, { color: palette.ink }]} numberOfLines={1}>{juzTitle(page)}</Text>
      </View>
      <Svg width={width} height={svgHeight} viewBox={`0 0 ${designWidth} ${designHeight}`}>
        <Rect x={6} y={6} width={988} height={designHeight - 12} fill="none" stroke={palette.frame} strokeWidth={7} />
        <Rect x={16} y={16} width={968} height={designHeight - 32} fill="none" stroke={palette.gold} strokeWidth={2.5} />
        {[[8, 8], [992, 8], [8, designHeight - 8], [992, designHeight - 8]].map(([x, y]) => (
          <Polygon
            key={`${x}-${y}`}
            points={`${x},${y - 8} ${x + 8},${y} ${x},${y + 8} ${x - 8},${y}`}
            fill={palette.gold}
          />
        ))}
        {shaped.map((line, index) => {
          if (!line || (opening && index >= 8)) return null;
          const kind = lines[index].kind;
          const center = lineTop + row * (index + 0.5);
          const scale = kind === "ayah" ? ayahScale : Math.min(
            kind === "surah" ? 0.092 : 0.104,
            lineWidth / Math.max(line.right - line.left, 1),
            row * 1.02 / Math.max(line.top - line.bottom, 1),
          );
          const x = (designWidth - (line.right + line.left) * scale) / 2;
          const baselineOffset = kind === "ayah" ? ayahTop + ayahBottom : line.top + line.bottom;
          const y = center + baselineOffset * scale / 2;
          const fill = kind === "surah" ? palette.frame : palette.ink;
          const strokeWidth = kind === "ayah" ? glyphStroke : glyphStroke * 0.5;
          return (
            <G key={index}>
              {kind === "surah" && (
                <Rect
                  x={22}
                  y={center - row * 0.42}
                  width={956}
                  height={row * 0.84}
                  rx={8}
                  fill={palette.surahFill}
                  stroke={palette.frame}
                  strokeWidth={2}
                />
              )}
              <Path
                d={line.path}
                transform={`translate(${x} ${y}) scale(${scale} ${-scale})`}
                fill={fill}
                stroke={strokeWidth > 0 ? fill : undefined}
                strokeWidth={strokeWidth > 0 ? strokeWidth : undefined}
                strokeLinejoin={strokeWidth > 0 ? "round" : undefined}
                strokeLinecap={strokeWidth > 0 ? "round" : undefined}
              />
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
    paddingHorizontal: 8,
    gap: 8,
  },
  caption: {
    flexShrink: 1,
    writingDirection: "rtl",
    fontSize: 13,
    fontFamily: fonts.body,
    includeFontPadding: true,
  },
});
