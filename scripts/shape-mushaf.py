"""Shape all pages offline: python -m pip install fonttools uharfbuzz."""

import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

ASSETS = Path(__file__).resolve().parents[1] / "assets"
FONT = ASSETS / "fonts/AmiriQuran-Regular.ttf"
DATA = json.loads((ASSETS / "madinah-pages.json").read_text(encoding="utf-8"))
SHAPER = hb.Font(hb.Face(FONT.read_bytes()))
AYAH_SIGN = SHAPER.get_nominal_glyph(0x06DD)
AYAH_ADVANCE = SHAPER.get_glyph_h_advance(AYAH_SIGN)
ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"
TATWEEL = "\u0640"
TATWEEL_ADVANCE = SHAPER.get_glyph_h_advance(SHAPER.get_nominal_glyph(ord(TATWEEL)))
MAX_SPACE_EXTRA = 245
FACE = TTFont(FONT)
GLYPHS = FACE.getGlyphSet()
OUTLINES = {}


class RelativePen(BasePen):
    """Make each outline positionable after an absolute SVG M command."""

    def __init__(self):
        super().__init__(GLYPHS)
        self.point = (0, 0)
        self.start = (0, 0)
        self.parts = []

    def command(self, name, *points):
        x, y = self.point
        out = " ".join(f"{round(a) - x} {round(b) - y}" for a, b in points)
        self.parts.append(name + out)
        self.point = tuple(round(n) for n in points[-1])

    def _moveTo(self, point):
        self.command("m", point)
        self.start = self.point

    def _lineTo(self, point):
        self.command("l", point)

    def _qCurveToOne(self, control, end):
        self.command("q", control, end)

    def _curveToOne(self, a, b, end):
        self.command("c", a, b, end)

    def _closePath(self):
        self.parts.append("z")
        self.point = self.start

    def _endPath(self):
        pass


@lru_cache(maxsize=None)
def outline(gid):
    glyph = GLYPHS[FACE.getGlyphName(gid)]
    pen = RelativePen()
    bounds = BoundsPen(GLYPHS)
    glyph.draw(pen)
    glyph.draw(bounds)
    if not pen.parts or bounds.bounds is None:
        return None
    OUTLINES[gid] = "".join(pen.parts)
    return bounds.bounds


def shape_buffer(text, *, find_joins=False):
    buffer = hb.Buffer()
    buffer.add_str(text)
    buffer.direction = "rtl"
    buffer.script = "arab"
    buffer.language = "ar"
    if find_joins:
        buffer.flags = hb.BufferFlags.PRODUCE_SAFE_TO_INSERT_TATWEEL
    hb.shape(SHAPER, buffer)
    return buffer


def word_gaps(text):
    """Keep pause marks and end-of-verse ornaments close to the preceding words."""
    return {
        i for i in range(1, len(text) - 1)
        if text[i] == " " and text[i + 1] != "\u06dd" and not unicodedata.category(text[i + 1]).startswith("M")
    }


def pack_line(text, kind, buffer, extra_space=0):
    x = y = 0
    glyphs = []
    bounds = [float("inf"), float("inf"), -float("inf"), -float("inf")]
    ayah_digits = []
    gaps = word_gaps(text) if extra_space else set()
    for info, pos in zip(buffer.glyph_infos, buffer.glyph_positions, strict=True):
        gid = info.codepoint
        if gid == 0:
            raise ValueError(f"Unmapped glyph in {text!r}")
        box = outline(gid)
        gx, gy = x + pos.x_offset, y + pos.y_offset
        # Amiri's zero-advance numerals are emitted before the sign in the RTL
        # run, but their GPOS offsets are relative to the far edge of the sign.
        if kind == "ayah" and text[info.cluster] in ARABIC_DIGITS:
            if not box or pos.x_advance != 0:
                raise ValueError(f"Unshaped ayah numeral in {text!r}")
            gx += AYAH_ADVANCE
            ayah_digits.append((gx + box[0], gx + box[2]))
        elif gid == AYAH_SIGN and box:
            if not ayah_digits or any(left < gx + box[0] or right > gx + box[2] for left, right in ayah_digits):
                raise ValueError(f"Ayah digits fall outside their sign in {text!r}")
            ayah_digits.clear()
        if box:
            glyphs.extend((gid, round(gx), round(gy)))
            for idx, value in enumerate((gx + box[0], gy + box[1], gx + box[2], gy + box[3])):
                bounds[idx] = (min if idx < 2 else max)(bounds[idx], value)
        x += pos.x_advance + (extra_space if info.cluster in gaps else 0)
        y += pos.y_advance
    if not glyphs:
        raise ValueError(f"Line produced no outlines: {text!r}")
    if ayah_digits:
        raise ValueError(f"Ayah number without a sign in {text!r}")
    return [*map(round, bounds), glyphs]


def shape(line):
    if not line["text"]:
        return None
    text = line["text"]
    if line["kind"] == "ayah":
        text = re.sub(r"[٠-٩]+", lambda match: "\u06dd" + match[0], text)
    buffer = shape_buffer(text, find_joins=line["kind"] == "ayah")
    return text, buffer, pack_line(text, line["kind"], buffer)


def advance(geometry):
    return geometry[2] - geometry[0]


def justification_positions(text, buffer):
    # HarfBuzz identifies insertion boundaries that preserve the Arabic shaping.
    safe = {
        info.cluster for info in buffer.glyph_infos
        if info.flags & hb.GlyphFlags.SAFE_TO_INSERT_TATWEEL
    }
    words = []
    for token in re.finditer(r"\S+", text):
        middle = (token.start() + token.end()) / 2
        positions = [
            i for i in range(token.start() + 1, token.end())
            if i in safe and unicodedata.category(text[i]).startswith("L")
            and text[i] != TATWEEL and text[i - 1] != TATWEEL
        ]
        if positions:
            words.append(sorted(positions, key=lambda i: (abs(i - middle), i))[:2])
    # Spread the first extensions across the line before using secondary joins.
    ordered = []
    for i in range(len(words) // 2):
        ordered.extend((words[i], words[-i - 1]))
    if len(words) % 2:
        ordered.append(words[len(words) // 2])
    return [word[0] for word in ordered], [
        word[1] for word in ordered if len(word) > 1 and abs(word[1] - word[0]) > 1
    ]


def justify(original, target):
    text, buffer, geometry = original
    delta = target - advance(geometry)
    gaps = len(word_gaps(text))
    if delta <= 4 or gaps == 0:
        return geometry
    primary, secondary = justification_positions(text, buffer)
    slots = primary + secondary
    elongations = dict.fromkeys(slots, 0)
    # Keep word spacing modest. Distribute typographic extensions across
    # words instead of filling the full difference with large gaps.
    desired = round(max(0, delta - gaps * 120) / TATWEEL_ADVANCE)
    order = primary * 2 + slots * 2 + secondary
    for index in order[:desired]:
        elongations[index] += 1

    def positioned():
        display = "".join(TATWEEL * elongations.get(i, 0) + char for i, char in enumerate(text))
        run = shape_buffer(display)
        return display, run, pack_line(display, "ayah", run)

    display, run, stretched = positioned() if desired and slots else original
    # The font may replace joining forms; use the actual measured width and
    # drop extensions if the new outlines run beyond the common column.
    while advance(stretched) > target and any(elongations.values()):
        index = max(elongations, key=elongations.get)
        elongations[index] -= 1
        display, run, stretched = positioned()
    extra = min(MAX_SPACE_EXTRA, (target - advance(stretched)) / gaps)
    if extra > 0:
        return pack_line(display, "ayah", run, extra)
    return stretched


def closes_surah(page_number, lines, index):
    if index + 1 < len(lines):
        return lines[index + 1]["kind"] in ("surah", "empty")
    return page_number == len(DATA["pages"]) or DATA["pages"][page_number][0]["kind"] == "surah"


def shape_page(page_number, lines):
    originals = [shape(line) for line in lines]
    target = max(advance(original[2]) for line, original in zip(lines, originals) if line["kind"] == "ayah")
    result = []
    for index, (line, original) in enumerate(zip(lines, originals)):
        if original is None:
            result.append(None)
            continue
        geometry = original[2]
        short_ending = advance(geometry) < target * 0.73 and closes_surah(page_number, lines, index)
        if line["kind"] == "ayah" and page_number > 2 and not short_ending:
            geometry = justify(original, target)
            if advance(geometry) > target + 2:
                raise ValueError(f"Line exceeds the page column: {page_number}:{index + 1}")
        result.append(geometry)
    return result


assert len(DATA["pages"]) == 604
assert all(len(page) == 15 for page in DATA["pages"])
pages = [shape_page(number, page) for number, page in enumerate(DATA["pages"], 1)]
out = ASSETS / "madinah-geometry.json"
with out.open("w", encoding="utf-8") as file:
    json.dump({"outlines": OUTLINES, "pages": pages}, file, separators=(",", ":"))
    file.write("\n")
print(f"Shaped {len(pages)} pages, {len(OUTLINES)} outlines, {out.stat().st_size:,} bytes")
