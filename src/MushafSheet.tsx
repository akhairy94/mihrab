import { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Polygon, Rect } from "react-native-svg";
import { fonts } from "./theme";
import { juzTitle, mushafPage, surahForPage } from "./quran";

const frame = "#146b45";
const gold = "#c4a15a";
const ink = "#050403";
const paper = "#fffdf8";
const designWidth = 1000;
const lineWidth = 920;

type ShapedLine = [number, number, number, number, number[]];
type Geometry = {
  outlines: Record<number, string>;
  pages: (ShapedLine | null)[][];
};

function composePath(glyphs: number[], outlines: Geometry["outlines"]) {
  let path = "";
  for (let i = 0; i < glyphs.length; i += 3) {
    path += `M${glyphs[i + 1]} ${glyphs[i + 2]}${outlines[glyphs[i]]}`;
  }
  return path;
}

export const MushafSheet = memo(function MushafSheet({ page, width, height }: { page: number; width: number; height: number }) {
  const surah = surahForPage(page);
  const lines = mushafPage(page);
  const opening = page <= 2;
  const { shaped, ayahWidth, ayahTop, ayahBottom } = useMemo(() => {
    // Load the bundled geometry when the reader opens, not at app startup.
    const geometry: Geometry = require("../assets/madinah-geometry.json");
    const shaped = geometry.pages[page - 1].map((line) => line && ({
      left: line[0],
      bottom: line[1],
      right: line[2],
      top: line[3],
      path: composePath(line[4], geometry.outlines),
    }));
    let ayahWidth = 0;
    let ayahTop = 0;
    let ayahBottom = 0;
    shaped.forEach((line, index) => {
      if (!line || lines[index].kind !== "ayah") return;
      ayahWidth = Math.max(ayahWidth, line.right - line.left);
      ayahTop = Math.max(ayahTop, line.top);
      ayahBottom = Math.min(ayahBottom, line.bottom);
    });
    return { shaped, ayahWidth, ayahTop, ayahBottom };
  }, [page, lines]);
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
    <View style={[styles.sheet, { width, height }]} accessible accessibilityLabel={lines.map((line) => line.text).filter(Boolean).join("\n")}>
      <View style={[styles.heading, { height: heading }]}>
        <Text style={styles.caption} numberOfLines={1}>{surah.name}</Text>
        <Text style={styles.caption} numberOfLines={1}>{juzTitle(page)}</Text>
      </View>
      <Svg width={width} height={svgHeight} viewBox={`0 0 ${designWidth} ${designHeight}`}>
        <Rect x={10} y={10} width={980} height={designHeight - 20} fill="none" stroke={frame} strokeWidth={10} />
        <Rect x={24} y={24} width={952} height={designHeight - 48} fill="none" stroke={gold} strokeWidth={3} />
        {[[12, 12], [988, 12], [12, designHeight - 12], [988, designHeight - 12]].map(([x, y]) =>
          <Polygon key={`${x}-${y}`} points={`${x},${y - 10} ${x + 10},${y} ${x},${y + 10} ${x - 10},${y}`} fill={gold} />,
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
                <Rect x={40} y={center - row * 0.42} width={lineWidth} height={row * 0.84} rx={8} fill="#eaf0e4" stroke={frame} strokeWidth={2} />
              )}
              <Path d={line.path} transform={`translate(${x} ${y}) scale(${scale} ${-scale})`} fill={kind === "surah" ? frame : ink} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: paper,
  },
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
    color: ink,
    writingDirection: "rtl",
    fontSize: 14,
    fontFamily: fonts.body,
    includeFontPadding: true,
  },
});
