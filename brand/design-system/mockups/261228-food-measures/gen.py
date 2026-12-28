"""Writes index.html from page.html: the app's own mark drawings and the shared page styles. Run once per round."""

import pathlib
import re

here = pathlib.Path(__file__).parent
marks = (here.parent.parent.parent.parent / "src/components/ui/day-mark/index.ts").read_text()
ticks = marks[marks.index("MARK_SYMBOLS: Record") :]


def path(pattern: str, text: str) -> str:
    found = re.search(pattern, text)
    assert found, pattern
    return found.group(1)


old = (here.parent / "261221-today-fill-round/index.html").read_text()
parts = {
    "/*BASE*/": old[old.index("  body { margin: 0;") : old.index("  /* ---- The stage")],
    "<!--MEASURES-->": old[old.rindex("<script>") :],
    "%BOX%": path(r"BOX_PATH =\s*'([^']+)'", marks),
    "%SOLID%": path(r"solid:\s*'([^']+)'", marks),
    "%TICK%": path(r"great: \{\s*path: '([^']+)'", ticks),
    "%WAVE%": path(r"partial: \{\s*path: '([^']+)'", ticks),
}
page = (here / "page.html").read_text()
for key, value in parts.items():
    assert key in page, key
    page = page.replace(key, value)
(here / "index.html").write_text(page)
