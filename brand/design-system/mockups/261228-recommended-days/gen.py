"""Writes index.html from the template mockup's head and measures script: run once per round."""
import pathlib, re
here = pathlib.Path(__file__).parent
idx = (here.parent.parent.parent.parent / "src/components/ui/day-mark/index.ts").read_text()
box = re.search(r"BOX_PATH =\s*'([^']+)'", idx).group(1)
zig = re.search(r"zigzag:\s*'([^']+)'", idx).group(1)
old = (here.parent / "261221-today-fill-round/index.html").read_text()
measures = old[old.rindex("<script>"):]
base = old[old.index("  body { margin: 0;"):old.index("  /* ---- The stage")]
page = (here / "page.html").read_text()
(here / "index.html").write_text(page.replace("/*BASE*/", base).replace("%BOX%", box).replace("%ZIG%", zig).replace("<!--MEASURES-->", measures))
