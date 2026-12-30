"""How large a request's body may be, and about what it takes once parsed (docs/api.md §3)."""

import re

#: The most a write's body may hold (K463). The largest thing one carries is a programme document,
#: 128 KiB as stored; an agent may send it as a string with every letter escaped, about 3.5 times
#: that. A parsed body takes up to 25 times its size in memory, and the container has 256 MB.
MAX_BODY = 512 << 10
#: The most a sign-in write's body may hold: those routes take one from anybody.
MAX_OPEN_BODY = 8 << 10
OPEN_PATHS = ("/api/auth/", "/api/invites/", "/api/oauth/requests/")
#: An import file may hold a whole account (the 5 MiB quota) with room for JSON's overhead.
MAX_IMPORT_BODY = 6 << 20
#: The most memory an import file may take once parsed, as `parsed_size` counts it. Fifty
#: activities marked and counted every week for twenty years come to 37 MB.
MAX_IMPORT_PARSED = 42_000_000

#: The parts of a JSON text that take memory of their own: a string (with the colon after it when
#: it is a key), a list, an object, and a number of more than one character. A string is read whole,
#: so nothing inside it counts, and one with no end runs to the end of the text.
_PART = re.compile(r'("(?:[^"\\]|\\.)*+"?)(\s*+:)?|(\[)|(\{)|[-\d][-+.\deE]++', re.DOTALL)


def parsed_size(text: str, most: int) -> int:
    """About how many bytes a JSON text takes once parsed, counted before it is. It stops soon after
    `most`. A key is held once however often it is written, as Python does."""
    size = 8 * text.count(",")
    keys: set[str] = set()
    for part in _PART.finditer(text):
        if size > most:
            break
        string, key, a_list, an_object = part.groups()
        if string is None:
            size += 110 if a_list else 230 if an_object else 32
            continue
        if key:
            size += 60
            if string in keys:
                continue
            keys.add(string)
        # One character outside Latin makes every character of its string wider.
        wide = not string.isascii() or "\\u" in string
        size += 60 + len(string) * (4 if wide else 1)
    return size


def body_limit(path: str) -> int:
    if path == "/api/import":
        return MAX_IMPORT_BODY
    return MAX_OPEN_BODY if path.startswith(OPEN_PATHS) else MAX_BODY
