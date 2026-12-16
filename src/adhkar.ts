import { afterPrayerAdhkar, dailyAdhkar } from "./hisn";
import type { SessionId } from "./types";

export type DhikrItem = {
  id: string;
  text: string;
  note?: string;
  surah?: number;
  ayah?: number;
  target?: number;
};

export type DhikrSession = {
  id: SessionId;
  title: string;
  lead: string;
  items: DhikrItem[];
};

export const sessions: DhikrSession[] = [
  {
    id: "morning",
    title: "أذكار الصباح",
    lead: "بعد الفجر",
    items: dailyAdhkar("morning"),
  },
  {
    id: "evening",
    title: "أذكار المساء",
    lead: "بعد العصر",
    items: dailyAdhkar("evening"),
  },
  {
    id: "after",
    title: "أذكار بعد الصلاة",
    lead: "بعد السلام",
    items: afterPrayerAdhkar(),
  },
  {
    id: "sleep",
    title: "أذكار النوم",
    lead: "قبل النوم",
    items: [
      { id: "s1", text: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا." },
      {
        id: "s2",
        text: "اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ.",
      },
      {
        id: "s3",
        text: "آية الكرسي",
        note: "تُفتح من المصحف",
        surah: 2,
        ayah: 255,
      },
      {
        id: "s4",
        text: "الإخلاص والمعوّذتان",
        note: "ثلاث مرات",
        surah: 112,
        ayah: 1,
        target: 3,
      },
    ],
  },
];

export function sessionById(id: SessionId) {
  return sessions.find((session) => session.id === id) ?? sessions[0];
}
