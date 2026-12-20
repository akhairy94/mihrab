import type { MushafTheme } from "./types";

export type ThemeColors = {
  bg: string;
  ink: string;
  green: string;
  greenDeep: string;
  gold: string;
  card: string;
  cardActive: string;
  muted: string;
  line: string;
  danger: string;
  heroBg: string;
  heroInk: string;
  heroAccent: string;
  onGreen: string;
};

export const lightColors: ThemeColors = {
  bg: "#f4efe4",
  ink: "#1c1915",
  green: "#1b4332",
  greenDeep: "#0d2818",
  gold: "#8a6a32",
  card: "#fffdf8",
  cardActive: "#efe8d8",
  muted: "#6b645b",
  line: "#e4dccb",
  danger: "#8c3a32",
  heroBg: "#0d2818",
  heroInk: "#f7f3ea",
  heroAccent: "#d7c7a2",
  onGreen: "#f7f3ea",
};

export const darkColors: ThemeColors = {
  bg: "#0e1512",
  ink: "#ece7dc",
  green: "#40916c",
  greenDeep: "#d8efe2",
  gold: "#d4b475",
  card: "#16211c",
  cardActive: "#1f3129",
  muted: "#9aa89f",
  line: "#26362e",
  danger: "#d9736a",
  heroBg: "#12291e",
  heroInk: "#f7f3ea",
  heroAccent: "#d7c7a2",
  onGreen: "#f7f3ea",
};

export const colors: ThemeColors = lightColors;

export type MushafPalette = {
  paper: string;
  ink: string;
  frame: string;
  gold: string;
  surahFill: string;
};

export const mushafPalettes: Record<MushafTheme, MushafPalette> = {
  paper: {
    paper: "#fffdf8",
    ink: "#000000",
    frame: "#146b45",
    gold: "#c4a15a",
    surahFill: "#eaf0e4",
  },
  sepia: {
    paper: "#f5ebd6",
    ink: "#1d140a",
    frame: "#16573b",
    gold: "#b08a42",
    surahFill: "#e9dec3",
  },
  night: {
    paper: "#101613",
    ink: "#f5f0e6",
    frame: "#4ca67c",
    gold: "#d4b475",
    surahFill: "#1c2b23",
  },
};

/** UI typefaces — Noto Kufi Arabic (OFL). Mushaf pages keep Madinah SVG outlines. */
export const fonts = {
  display: "NotoKufiArabic",
  body: "NotoKufiArabic",
  bold: "NotoKufiArabic-Bold",
};

export const rtl = {
  textAlign: "right" as const,
  writingDirection: "rtl" as const,
};
