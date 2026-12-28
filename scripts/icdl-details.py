"""Extract bibliographic fields from a directory of cached ICDL book cards keyed by ID."""
import argparse
import json
import re
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIELD = re.compile(r"(?:^|<br\s*/?>|</ul>)\s*(Title|Language|Type|Genre|Created by|Abstract|Publisher|Published in|Published|ISBN|Contributed by|Note):\s*", re.I)


def plain(fragment):
    fragment = re.sub(r"<br\s*/?>", "\n", fragment, flags=re.I)
    return "\n".join(line for raw in unescape(re.sub(r"<[^>]*>", "", fragment)).splitlines()
                     if (line := " ".join(raw.split())))


def extract(page):
    body = page.split('id="body"', 1)[1].split(">", 1)[1].split("</div>", 1)[0].strip()
    fields = list(FIELD.finditer(body))
    card = {}
    for index, match in enumerate(fields):
        label = match[1]
        raw = body[match.end():fields[index + 1].start() if index + 1 < len(fields) else len(body)]
        raw = re.split(r"<br\s*/?>\s*(?:This book is in the public domain|Copyright\b)", raw, maxsplit=1, flags=re.I)[0]
        if label == "Note":
            continue
        if label == "Title":
            raw = raw.split("<br", 1)[0]
        if label == "Created by":
            credits = []
            for entry in re.split(r"<li\b[^>]*>", raw, flags=re.I)[1:]:
                name, bracket, roles = plain(entry).rpartition(" (")
                credits.append({"name": name if bracket else plain(entry),
                                "roles": roles.rstrip(")").split(":::") if bracket else []})
            card["contributors"] = credits
        elif text := plain(raw):
            card[label] = text
    return card


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    cache = parser.parse_args().cache
    books = json.loads((ROOT / "public/assets/catalogue-navigation.json").read_text())["books"]
    cards = {b["key"]: extract((cache / (b["key"] + ".html")).read_text()) for b in books}
    if not all(c.get("Title") for c in cards.values()):
        raise ValueError("Missing ICDL card title")
    (ROOT / "data/icdl-details.json").write_text(json.dumps(cards, ensure_ascii=False, indent=1) + "\n")
