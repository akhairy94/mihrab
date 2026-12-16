"""Refresh the bundled Arabic text from the official Hisn al-Muslim API."""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess
import unicodedata

ASSETS = Path(__file__).resolve().parents[1] / "assets"
API = "https://hisnmuslim.com/api/ar"
# General remembrance and everyday occasions; no funeral, conflict, private,
# or after-prayer chapters in the independent popup bank.
POPUP_CHAPTERS = (
    130, 131, 129, 128, 122, 123, 125, 126, 106, 107, 108, 104, 34, 35, 41,
    42, 43, 44, 46, 27, 1, 28, 29, 30, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    14, 15, 17, 18, 19, 20, 21, 22, 61, 62, 63, 64, 65, 66, 67, 68,
    69, 70, 71, 72, 73, 76, 77, 82, 84, 85, 86, 87, 89, 92, 93, 94, 95,
    96, 97, 98, 99, 100, 101, 102, 103, 45, 47, 48, 49, 50, 53, 78, 79, 80,
    83, 90, 91, 110, 111, 113, 114, 117, 118, 119, 124, 127,
)
# These source entries describe an action or hadith, not a recitation.
NARRATION_IDS = {21, 24, 26, 140, 141, 143, 179, 188, 225, 242, 264}


def load(chapter):
    body = subprocess.check_output([
        "curl", "--silent", "--show-error", "--fail", "--location", "--retry", "2",
        "--max-time", "25", "--user-agent", "Mozilla/5.0", f"{API}/{chapter}.json",
    ])
    (title, rows), = json.loads(body).items()
    return chapter, (title, rows)


def compact(text):
    return " ".join(text.split())


def key(text):
    text = unicodedata.normalize("NFKD", text)
    return "".join(c for c in text if unicodedata.category(c).startswith("L") and c != "ـ")


def write(name, data):
    (ASSETS / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


with ThreadPoolExecutor(max_workers=8) as pool:
    chapters = dict(pool.map(load, dict.fromkeys((27, 25, *POPUP_CHAPTERS))))

sessions = {}
for name, chapter, expected in (("daily", 27, list(range(75, 99))), ("after", 25, list(range(66, 74)))):
    _, rows = chapters[chapter]
    assert [row["ID"] for row in rows] == expected
    sessions[name] = [
        {"id": row["ID"], "text": compact(row["ARABIC_TEXT"]), "repeat": int(row["REPEAT"])}
        for row in rows
    ]

popups = []
seen = set()
for chapter in POPUP_CHAPTERS:
    title, rows = chapters[chapter]
    for row in rows:
        if row["ID"] in NARRATION_IDS:
            continue
        # A standalone recitation, not narration or an incomplete excerpt.
        original = compact(row["ARABIC_TEXT"])
        quote = re.match(r"^\(\((.+?)\)\)", original)
        if quote:
            text = quote[1].strip()
        elif original.startswith("(") and "[" not in original:
            text = original.strip("() .")
        else:
            continue
        if row["ID"] == 18:
            text = re.split(r"[،,]\s*ث[ُّ]*م[َّ]*", text)[0]
        if row["ID"] == 178:
            text = "بِسْمِ اللَّهِ فِي أَوَّلِهِ وَآخِرِهِ"
        if row["ID"] == 259:
            text = "سُبْحَانَ اللَّهِ الْعَظِيمِ وَبِحَمْدِهِ"
        # Do not pick entries containing extra instructions or quoted dialogue.
        if not 8 <= len(text) <= 270 or re.search(r"[()﴿﴾\[\]«»]", text) or len(text.split()) < 2:
            continue
        normalized = key(text)
        if normalized in seen:
            continue
        seen.add(normalized)
        occasion = {
            93: "أذكار الصباح", 94: "أذكار الصباح", 95: "أذكار الصباح", 97: "أذكار المساء",
            178: "عند نسيان التسمية أول الطعام",
        }.get(
            row["ID"], compact(title).replace("مترلا", "منزلًا"),
        )
        popups.append({"id": row["ID"], "chapter": chapter, "occasion": occasion, "text": text})
        if len(popups) == 100:
            break
    if len(popups) == 100:
        break

assert len(popups) == 100, f"Only {len(popups)} short entries; review the upstream source before updating."
write("hisn-sessions.json", sessions)
write("hisn-popups.json", popups)
