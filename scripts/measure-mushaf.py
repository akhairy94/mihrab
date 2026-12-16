"""Generate offline line widths with HarfBuzz (python -m pip install uharfbuzz)."""

import json
import re
from pathlib import Path

import uharfbuzz as hb

assets = Path(__file__).resolve().parents[1] / "assets"
data = json.loads((assets / "madinah-pages.json").read_text(encoding="utf-8"))
font = hb.Font(hb.Face((assets / "fonts/AmiriQuran-Regular.ttf").read_bytes()))


def width(line):
    if line["kind"] not in ("ayah", "basmala"):
        return 0
    # Amiri Quran positions digits inside the Quranic end-of-ayah sign.
    text = re.sub(r"[٠-٩]+", lambda match: "\u06dd" + match[0], line["text"])
    buffer = hb.Buffer()
    buffer.add_str(text)
    buffer.direction = "rtl"
    buffer.script = "arab"
    buffer.language = "ar"
    hb.shape(font, buffer)
    if any(glyph.codepoint == 0 for glyph in buffer.glyph_infos):
        raise ValueError(f"Unmapped glyph in {text!r}")
    return sum(glyph.x_advance for glyph in buffer.glyph_positions)


widths = [[width(line) for line in page] for page in data["pages"]]
(assets / "madinah-line-widths.json").write_text(
    json.dumps({"unitsPerEm": font.face.upem, "widths": widths}, separators=(",", ":")) + "\n",
    encoding="utf-8",
)
