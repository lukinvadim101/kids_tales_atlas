"""Refresh the offline Global Digital Library index from its public book feeds."""
import concurrent.futures
from collections import Counter, defaultdict
from datetime import datetime
from html import unescape
import json
import re
import subprocess
import sys
from pathlib import Path

API = "https://content.digitallibrary.io/wp-json/content-api/v1/"
ROOT = Path(__file__).resolve().parents[1]


def download(cache, name):
    if not re.fullmatch(r"[a-z-]+", name):
        raise ValueError(name)
    path = cache / (name + ".json")
    if not path.exists():
        url = API + ("languages" if name == "languages" else "books/" + name)
        raw = subprocess.check_output(["curl", "-fsS", "--retry", "3", "--max-time", "60",
                                       "--max-filesize", "20000000", url])
        json.loads(raw)
        path.write_bytes(raw)
    return json.loads(path.read_bytes())


def date_page(cache, page):
    path = cache / f"dates-{page}.json"
    if not path.exists():
        url = ("https://content.digitallibrary.io/wp-json/wp/v2/book"
               f"?_fields=id,date&orderby=id&order=asc&per_page=100&page={page}")
        raw = subprocess.check_output(["curl", "-fsS", "--max-time", "45", "--retry", "3",
                                       "--max-filesize", "1000000", "-D", "-", url])
        headers, body = raw.rsplit(b"\r\n\r\n", 1)
        pages = int(re.search(br"x-wp-totalpages:\s*(\d+)", headers, re.I)[1])
        path.write_text(json.dumps([pages, json.loads(body)]))
    return json.loads(path.read_text())


def listing_years(cache, pool):
    pages, first = date_page(cache, 1)
    records = first[:]
    for count, batch in pool.map(lambda n: date_page(cache, n), range(2, pages + 1)):
        if count != pages:
            raise ValueError("GDL pagination changed during refresh")
        records.extend(batch)
    years = {row["id"]: datetime.fromisoformat(row["date"]).year for row in records}
    if len(years) != len(records):
        raise ValueError("Duplicate GDL date record")
    return years


def credits(cache, code):
    path = cache / f"credits-{code}.json"
    if not path.exists():
        url = "https://content.digitallibrary.io/wp-json/h5p-restapi-content/v1/lang/" + code
        raw = subprocess.check_output(["curl", "-fsS", "--max-time", "60", "--retry", "2",
                                       "--max-filesize", "80000000", url])
        rows = json.loads(raw)["data"]
        # Discard all chapter content. Keep the metadata cache outside the catalog.
        items = [[b["bookId"], b.get("publisher"),
                  [c.get("name", "") for c in (b.get("contributors") or []) if isinstance(c, dict)]]
                 for b in rows]
        path.write_text(json.dumps(items))
    return json.loads(path.read_text())


# One country per edition, with the evidence type exposed on the card. See docs/SOURCES.md.
# Use the original GDL slugs before normalization. Some suffixes refer to provinces.
REGIONS = {
    "ne-np": "NP", "fa-af": "AF", "ha-ng": "NG", "sd-pk": "PK", "so-et": "ET",
    "zh-cn": "CN", "en-id": "ID", "es-es": "ES", "es-ni": "NI", "fr-ca": "CA",
    "km-vn": "VN", "th-vn": "VN", "sw-ke": "KE", "kam": "KE", "pt-br": "BR",
    **dict.fromkeys(("ace ang-ma bjn bbc mhy nij gbi-lo jav-ce jav-ea ker-ja lan-pa lar-ent "
                     "mad ms-ja ms-ri mqy ptu min-ws ms-pa pon-ns sas tet-teng tnw").split(), "ID"),
}
# Documented GDL program-language associations, not a general language-to-country lookup.
PROGRAMS = {
    "SN": "wo ff srr", "PK": "bcc brh pbu pbt ur", "LA": "lo-laoo",
    "PG": "tpi enq ho", "NP": "taj", "MW": "lon tum yao", "AF": "ps",
    "BD": "bn", "KH": "km", "TL": "tet", "BT": "dz", "ID": "id",
    "VN": "vi bdq cja ede hmn jra mnn",
}
PROGRAM_COUNTRY = {code: country for country, codes in PROGRAMS.items() for code in codes.split()}
PROVIDERS = {
    "pratham books": "IN", "pratham book": "IN", "storyweaver": "IN",
    "storyweaver community": "IN", "book dash": "ZA", "bookdash": "ZA",
    "african storybook": "ZA", "african storybook initiative": "ZA",
    "african storybook project": "ZA", "3asafeer": "AE", "asafeer": "AE",
    "the asia foundation": "US", "asia foundation": "US",
    "the asia foundation - let's read": "US", "let's read. the asia foundation": "US",
    "kim dong publishing house": "VN",
}


def country_for(code, provider, publisher, names):
    if code in REGIONS:
        return REGIONS[code], "Edition region"
    if provider == "Enabling Writers Initiative":
        if code in {"thl", "bho", "dty", "awa", "mai", "new"}:
            return "NP", "Book project"
        if code in {"kak", "ceb"}:
            return "PH", "Book project"
    if provider == "USAID" and code in {"am", "om", "sid", "wal"}:
        return "ET", "Book project"
    if "Pakistan Reading Project" in names:
        return "PK", "Book project"
    if any(re.match(r"^All Children Reading(?: -)? Cambodia\b", str(name).strip(), re.I) for name in names):
        return "KH", "Book project"
    if code in PROGRAM_COUNTRY:
        return PROGRAM_COUNTRY[code], "GDL language program"
    for label in (publisher, provider):
        key = label.casefold().replace("’", "'").replace("´", "'").replace("–", "-")
        if key in PROVIDERS:
            return PROVIDERS[key], "Content provider"
    return None, None


# Some source slugs are local abbreviations, not BCP 47 language tags.
CODES = {
    "aktw": "tw-x-akuapem", "astw": "tw-x-ashanti", "ang-ma": "akb",
    "bur": "my", "nyan": "ny", "id-be": "id-x-be", "gbi-lo": "gbi-x-lo",
    "jav-ce": "jv-x-ce", "jav-ea": "jv-x-ea", "ker-ja": "kvr",
    "lan-pa": "dna", "lar-ent": "ms-x-lar-ent", "ms-ja": "jax", "ms-ri": "ms-x-ri",
    "min-ws": "min", "ms-pa": "mui", "pon-ns": "pns", "ceb-fil": "ceb-PH",
    "tet-teng": "tet-ID", "xxm": "xmm",
}
UPLOADS = "https://content.digitallibrary.io/wp-content/uploads/"


def edition(book, years, by_id):
    topics = {item["name"] for item in book["topic"]}
    title = unescape(book["title"]).strip()
    if not title or not topics.intersection({"Library Books", "Classroom Books"}):
        return None
    if "Read aloud" in topics:
        topics.remove("Read aloud")
        topics.add("Read Aloud")
    topics.discard("Collections")
    languages = [lang["slug"] for lang in book["language"]]
    row = dict(id=book["postId"], path=book["url"], title=title,
               languages=[CODES.get(code, code) for code in languages],
               topics=sorted(topics), publisher=unescape(book["publisher"]).strip())
    row["gdlYear"] = years[row["id"]]
    publisher, names = by_id.get(row["id"], ("", []))
    publisher = unescape(publisher).strip() if isinstance(publisher, str) else ""
    country, role = country_for(languages[0], row["publisher"], publisher, names)
    if country:
        row.update(country=country, role=role)
    if not row["publisher"]:
        row["publisher"] = publisher
    if book["license"]:
        license_id = book["license"][0]["slug"].removesuffix("-2")
        if not re.fullmatch(r"cc-by(?:-nc)?(?:-sa)?-[34]-0", license_id):
            raise ValueError(license_id)
        row["license"] = license_id
        cover = book["thumbnail"] or next(
            url for url in book["h5pFiles"] if re.search(r"/cover(Image)?\.", url))
        if not cover.startswith(UPLOADS):
            raise ValueError(cover)
        row["cover"] = cover[len(UPLOADS):]
        # Some classroom feeds list an empty interactive book with only a cover.
        files = book["h5pFiles"]
        cover_only = len(files) == 1 and files[0].endswith("/images/coverImage.jpg")
        if not cover_only and (book["h5pLibrary"] or {}).get("name") == "H5P.InteractiveBookSimple":
            row["h5p"] = int(book["h5pId"])
    return row



def link_editions(rows, feeds, credits):
    """Store only the representative post ID, never the source file lists."""
    posts = {row["id"]: row for row in rows}
    parent = {key: key for key in posts}

    def root(key):
        while key != parent[key]:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    def join(keys):
        roots = {root(k) for k in keys}
        leader = min(roots)
        for key in roots:
            parent[key] = leader

    # The same work may be published under several IDs. Shared H5P
    # illustration sets also identify translations with unrelated titles.
    images_by_file = defaultdict(list)
    sizes = {}
    works = defaultdict(list)
    for feed in feeds.values():
        for book in feed:
            key = book["postId"]
            if key not in posts:
                continue
            images = frozenset(url.split("/")[-1] for url in book["h5pFiles"]
                               if re.search(r"[a-f0-9]{24,}\.(?:png|jpe?g)$", url, re.I))
            if len(images) >= 3:
                # Translated pages may replace a title image or add a credit.
                shared = Counter(other for image in images for other in images_by_file[image])
                for other, count in shared.items():
                    if count >= 3 and count >= 0.75 * max(len(images), sizes[other]):
                        join([key, other])
                sizes[key] = len(images)
                for image in images:
                    images_by_file[image].append(key)
            work = book.get("bookId")
            if not work:
                continue
            provider = re.sub(r"\W+", "", posts[key]["publisher"].casefold())
            works[work, provider].append(key)

    def ambiguous(keys):
        titles = defaultdict(set)
        for key in keys:
            row = posts[key]
            lang = row["languages"][0].split("-")[0]
            titles[lang].add(re.sub(r"\W+", "", row["title"].casefold()))
        # A few feeds list both the original English and localized title.
        english = titles["en"]
        return len(english) > 1 or any(len(values - english) > 1 for values in titles.values())

    # Some providers reused one bookId for a whole batch. Only link those
    # rows with a matching first credit and no conflicting editions.
    for keys in works.values():
        if len(keys) < 2:
            continue
        if not ambiguous(keys):
            join(keys)
            continue
        by_creator = {}
        for key in keys:
            names = credits.get(key, ("", []))[1]
            name = " ".join(str(names[0] or "").casefold().split()) if names else ""
            if name:
                by_creator.setdefault(name, []).append(key)
        for group in by_creator.values():
            if not ambiguous(group):
                join(group)
    for key, row in posts.items():
        if root(key) != key:
            row["sameWorkAs"] = root(key)


if __name__ == "__main__":
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    codes = [lang["slug"] for lang in download(cache, "languages")]
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        years = listing_years(cache, pool)
        feeds = dict(zip(codes, pool.map(lambda code: download(cache, code)["books"], codes)))
        relevant = [code for code, batch in feeds.items() if any(
            t["name"] in {"Library Books", "Classroom Books"} for b in batch for t in b["topic"])]
        by_id = {int(key): (publisher, names)
                 for batch in pool.map(lambda code: credits(cache, code), relevant)
                 for key, publisher, names in batch}
    rows = [row for batch in feeds.values() for book in batch if (row := edition(book, years, by_id))]
    rows.sort(key=lambda row: row["id"])
    if not rows or len({row["id"] for row in rows}) != len(rows):
        raise ValueError("Empty feed or duplicate edition")
    link_editions(rows, feeds, by_id)
    output = ROOT / "data" / "gdl.json"
    output.write_text("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":"))
                                           for row in rows) + "\n]\n", encoding="utf8")
    print(len(rows), "editions,", sum("h5p" in row for row in rows), "interactive books")
