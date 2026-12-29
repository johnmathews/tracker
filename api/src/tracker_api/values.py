"""Numbers, text and JSON from outside, read as the web app's JavaScript reads them.

Everything that checks a body, a file or a stored document starts from these.
"""

import json
import math
import re
import sys


def as_number(v: object) -> float | None:
    """What JavaScript's JSON.parse makes of `v`, when that is a finite number; else None.

    JavaScript has one number type: an integer past a double's range parses as Infinity, and a
    large one rounds to the nearest double. `bool` is not a number.
    """
    if isinstance(v, bool) or not isinstance(v, int | float):
        return None
    if isinstance(v, int):
        if abs(v) > sys.float_info.max:
            return None
        v = float(v)
    return v if math.isfinite(v) else None


def js_round(x: float) -> int:
    """`Math.round`: halves go up (2.5 → 3, -2.5 → -2), not to even as `round()` does."""
    floor = math.floor(x)
    return floor + 1 if x - floor >= 0.5 else floor


def to_int(v: object, fallback: int) -> int:
    n = as_number(v)
    return fallback if n is None else js_round(n)


def clamp(n: int, lo: int, hi: int) -> int:
    return max(lo, min(hi, n))


def whole(x: float) -> int | float:
    """12.0 → 12, so JSON output matches JavaScript's (which has one number type)."""
    return int(x) if x.is_integer() else x


BLANK = " \t\n\r"
#: What JavaScript's `String.prototype.trim` takes from a string's ends: its WhiteSpace (tab,
#: vertical tab, form feed, space, no-break space, U+FEFF and every Zs space) and LineTerminator
#: (line feed, carriage return, U+2028, U+2029). Python's `str.strip()` differs: it keeps U+FEFF
#: and takes U+0085 and U+001C to U+001F.
JS_SPACE = (
    "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a"
    "\u2028\u2029\u202f\u205f\u3000\ufeff"
)


def js_trim(text: str) -> str:
    """`text` trimmed as the app's `trim()` trims it (JS_SPACE), so a name the app saves and the
    API checks are the same name."""
    return text.strip(JS_SPACE)


def normalise_text(v: object, limit: int) -> str | None:
    """A usable text: a string with spaces, tabs and line breaks trimmed from its ends, cut to
    `limit` code points and trimmed again; None for anything else or for nothing left."""
    if not isinstance(v, str):
        return None
    text = v.strip(BLANK)[:limit].strip(BLANK)
    return text or None


def _reject_constant(name: str) -> None:
    raise ValueError(name)


_SURROGATE = re.compile(r"[\ud800-\udfff]")
_SURROGATE_ESCAPE = re.compile(r"\\u[dD][89a-fA-F]")


def _has_surrogate(parsed: object) -> bool:
    """Whether any text in parsed JSON, a key included, holds a lone surrogate. An escaped pair has
    been read as the one character it stands for."""
    left = [parsed]
    while left:
        v = left.pop()
        if isinstance(v, str):
            if _SURROGATE.search(v):
                return True
        elif isinstance(v, list):
            left.extend(v)
        elif isinstance(v, dict):
            left.extend(v)
            left.extend(v.values())
    return False


def parse_json(text: str) -> object:
    """`JSON.parse`, which has no NaN or Infinity; None for anything that is not JSON.

    Two cases differ from JavaScript on purpose. Nesting deep enough to exhaust Python's recursion
    limit, which no export comes near, and strings holding a lone surrogate (`"\\ud800"`), which
    SQLite cannot store as UTF-8, both count as not JSON.
    """
    try:
        parsed = json.loads(text, parse_constant=_reject_constant)
    except (ValueError, RecursionError):
        return None
    # Only an escape can make one, or text that never was UTF-8.
    if (_SURROGATE_ESCAPE.search(text) or _SURROGATE.search(text)) and _has_surrogate(parsed):
        return None
    return parsed
