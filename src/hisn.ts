import sources from "../assets/hisn-sessions.json";
import popups from "../assets/hisn-popups.json";
import type { DhikrItem } from "./adhkar";
import type { PrayerKey } from "./types";

type HisnRow = (typeof sources.daily)[number];

function recitation(row: HisnRow): string {
  const wrapped = row.text.match(/^\(\(([\s\S]+?)\)\)/);
  return (wrapped?.[1] ?? row.text).replace(/\s*\*\s*/g, "\n");
}

function quranLink(id: number) {
  if (id === 75 || id === 71) return { surah: 2, ayah: 255 };
  if (id === 76 || id === 70) return { surah: 112, ayah: 1 };
  return {};
}

const eveningText: Record<number, (text: string) => string> = {
  77: (text) => text.replace("أَصْبَحْنَا وَأَصْبَحَ", "أَمْسَيْنَا وَأَمْسَى")
    .replace(/رَبِّ أَسْأَلُكَ .*?(?=رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ)/,
      "رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، "),
  78: () => "اللَّهُمَّ بِكَ أَمْسَيْنَا, وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ.",
  80: (text) => text.replace("أَصْبَحْتُ", "أَمْسَيْتُ"),
  81: (text) => text.replace("أَصْبَحَ", "أَمْسَى"),
  89: () => "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ رَبِّ الْعَالَمِينَ، اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ هَذِهِ اللَّيْلَةِ: فَتْحَهَا، وَنَصْرَهَا، وَنُورَهَا، وَبَرَكَتَهَا، وَهُدَاهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِيهَا وَشَرِّ مَا بَعْدَهَا.",
  90: (text) => text.replace("أَصْبَحْنا", "أَمْسَيْنَا"),
};

export function dailyAdhkar(mode: "morning" | "evening"): DhikrItem[] {
  return sources.daily.filter(({ id }) =>
    mode === "morning" ? id !== 97 : ![93, 94, 95].includes(id),
  ).map((row) => {
    let text = recitation(row).replace(/\s*\(ثلاثَ مرَّاتٍ\)\.?$/, "");
    if (mode === "evening") text = eveningText[row.id]?.(text) ?? text;
    return {
      id: `${mode}-${row.id}`,
      text,
      target: row.id === 83 ? 7 : row.repeat,
      note: row.id === 92 ? "أو مرة واحدة عند الكسل، كما ورد في المصدر." : undefined,
      ...quranLink(row.id),
    };
  });
}

export function afterPrayerAdhkar(prayer?: PrayerKey): DhikrItem[] {
  return sources.after.flatMap((row): DhikrItem[] => {
    const text = recitation(row).replace(/،\s*بسم/g, "\n\nبسم");
    const item = { id: `after-${row.id}`, text, target: row.repeat, ...quranLink(row.id) };
    switch (row.id) {
      case 66: {
        const [forgiveness, peace] = text.split("(ثَلاَثَاً)");
        return [
          { id: "after-66-forgiveness", text: forgiveness.trim(), target: 3 },
          { ...item, text: peace.trim() },
        ];
      }
      case 67: {
        const [tahlil, invocation] = text.split("[ثلاثاً]،");
        return [
          { id: "after-67-tahlil", text: tahlil.trim(), target: 3 },
          { ...item, text: invocation.trim() },
        ];
      }
      case 69: {
        const [tasbih, tahlil] = text.split("(ثلاثاً وثلاثين)");
        return [
          ...tasbih.split("،").map((phrase, index) => ({
            id: `after-69-${index}`, text: phrase.trim(), target: 33,
          })),
          { ...item, text: tahlil.trim(), target: 1 },
        ];
      }
      case 72: return prayer === "fajr" || prayer === "maghrib" ? [item] : [];
      case 73: return prayer === "fajr" ? [item] : [];
      default: return [item];
    }
  });
}

export const popupAdhkar = popups.map(({ text, occasion }) => ({ text, occasion }));
