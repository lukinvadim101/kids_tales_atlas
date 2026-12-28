"""Rebuild the eight curated collection slices. Requires Python 3, lxml and Pillow.

Usage: python scripts/ingest_collections.py [--cache DIRECTORY]
The cache stores unmodified public-domain source files. Each book's headings and
front matter were checked against its catalogue record before choosing this slice.
"""

import argparse
import hashlib
import json
import re
import tempfile
import unicodedata
import urllib.request
from pathlib import Path

from lxml import html
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MIRROR = "https://www.mirrorservice.org/sites/ftp.ibiblio.org/pub/docs/books/gutenberg"
USA_PD = "Public domain in the USA"
SCAN = "https://archive.org/details/cu31924023266855/page/n21/mode/1up"
SCAN_IMAGE = "https://archive.org/download/cu31924023266855/page/n21_w900.jpg"
MET = "https://www.metmuseum.org/art/collection/search/352142"

# Dates refer to the collected or translated version. The oral traditions
# predate many printed editions and are deliberately not assigned these dates.
BOOKS = {
    35853: ("Japan", "East Asia", "Fairy tale", "Japanese Fairy Tales", "Grace James (reteller)", 1910),
    24714: ("Brazil", "South America", "Folk tale", "Fairy Tales from Brazil", "Elsie Spicer Eells (reteller)", 1917),
    7128: ("India", "South Asia", "Fairy tale", "Indian Fairy Tales", "Joseph Jacobs (editor)", 1892),
    29939: ("China", "East Asia", "Fairy tale", "The Chinese Fairy Book", "Richard Wilhelm (editor)", 1921),
    34655: ("Nigeria", "Africa", "Folk tale", "Folk Stories from Southern Nigeria, West Africa", "Elphinstone Dayrell (collector)", 1910),
    18450: ("Hawaiʻi", "Oceania", "Legend", "Hawaiian Folk Tales", "Thomas G. Thrum (compiler)", 1907),
    28932: ("Greenland", "North America", "Folk tale", "Eskimo Folk-Tales", "Knud Rasmussen (collector)", 1921),
    24473: ("Iran", "Middle East", "Fairy tale", "The Cat and the Mouse: A Book of Persian Fairy Tales", "Hartwell James (editor)", 1906),
}

# Titles selected from the indices; only complete chapters are extracted.
HAWAII = {
    "Snaring the Sun": "A. O. Forbes",
    "The Origin of Fire": "A. O. Forbes",
    "Pele and the Deluge": "A. O. Forbes",
    "Pele and Kahawali": "William Ellis",
    "Kapeepeekauila; Or, The Rocks of Kana": "A. O. Forbes",
    "Kahalaopuna, Princess of Manoa": "E. M. Nakuina",
    "The Punahou Spring": "E. M. Nakuina",
    "Oahunui": "E. M. Nakuina",
    "Battle of the Owls": "Joseph M. Poepoe",
    "The Shark-Man, Nanaue": "E. M. Nakuina",
}

PLATES = {
    (35853, "Green Willow"): ("green-willow.jpg", "Green Willow", "Warwick Goble"),
    (35853, "The Flute"): ("illus010.jpg", "The Flute", "Warwick Goble"),
    (35853, "The Star Lovers"): ("illus065.jpg", "The Star Lovers", "Warwick Goble"),
    (35853, "The Sea King and the Magic Jewels"): ("illus045.jpg", "The Sea King and the Magic Jewels", "Warwick Goble"),
    (24714, "How Night Came"): ("image_001.jpg", "How Night Came", "Helen M. Barton"),
    (24714, "How the Rabbit Lost His Tail"): ("image_002.jpg", "How the Rabbit Lost His Tail", "Helen M. Barton"),
    (24714, "How the Toad Got His Bruises"): ("image_003.jpg", "How the Toad Got His Bruises", "Helen M. Barton"),
    (7128, "The Lion and the Crane"): ("image_045.jpg", "The Lion and the Crane", "John D. Batten, hand colouring by Gloria Cardew"),
    (7128, "How the Raja's Son won the Princess Labam"): ("image_016.jpg", "Princess Labam", "John D. Batten, hand colouring by Gloria Cardew"),
    (29939, "The Herd Boy and the Weaving Maiden"): ("cfb04.jpg", "The crows come flying and form a bridge over which the Weaving Maiden crosses the Silver River.", "George W. Hood"),
    (24473, "The Cat and the Mouse"): ("14.jpg", "Nobody was happier than this cat", "John R. Neill"),
}


# The source bytes reviewed against the public-domain declaration on each
# linked PG catalogue record. Reject changed editions until rechecked.
REVIEWED_SOURCE_HASHES = {
    35853: "836d7208f5fc4147ce9d9603f1869a0f0a3a328f508274192f21849363fa1715",
    24714: "e9325ba8748f52c30b97d826483e6ae0dcaaa734a36781921c53ebc2e268ae2e",
    7128: "79fff917888b8b516cb3207e5539840bfd2ae221728e80231b100002d481ecd2",
    29939: "8e6262950f1eb1f83839bc37aaeb0d1472485d9692a6f9d7059f84ad34904ea4",
    34655: "331485df054e361ebf3a2f8cbfeb7ee7c6e3f4a2d7685f857204acaeacd1773e",
    18450: "d93ba1154f1b4b16f77c4102c17cf507450f609407fd91eba291f04d4e213946",
    28932: "4229e61eceb0292b3d3858d9183c652e6dccbcbd22a7d45c322e7476f68ba8b4",
    24473: "186ddef240c5315fd193cf3361bd92ae266fb46adea7ff5ebf6e01e55a5c80d8",
}

# Genre refinements and brief editorial descriptions are based on the linked chapters.
GENRE_OVERRIDES = {
    "The Lion and the Crane": "Fable",
    "The Talkative Tortoise": "Fable",
    "The Cruel Crane Outwitted": "Fable",
    "The Fox and the Tiger": "Fable",
    "The Fox and the Raven": "Fable",
    "The Coming of Men, A Long, Long While Ago": "Myth",
    "How the Five Ancients Became Men": "Myth",
    "The Story of Susa, the Impetuous": "Myth",
    "Snaring the Sun": "Myth",
}
SUMMARIES = {
    "Green Willow": "Sent on a mission by the Lord of Noto, a young samurai finds shelter with a family whose daughter is named for a willow tree.",
    "How Night Came": "In a world of unending daylight, the daughter of the Great Sea Serpent sends messengers to bring back night from her father's underwater kingdom.",
    "The Lion and the Crane": "A crane ventures inside a lion's mouth to remove a bone. When they meet again, the bird discovers what gratitude means to a lion.",
    "The Herd Boy and the Weaving Maiden": "A herd boy and a celestial weaver live on opposite sides of the Silver River. Each year a flock of birds bridges the distance between them.",
    "The Star Lovers": "The Weaving Maiden and the Herd Boy are separated by the Bright River of Heaven. On one night each year, magpies gather to carry the maiden across.",
    "Snaring the Sun": "When the days are too short for his mother to dry her kapa cloth, Maui sets out with cords of coconut fibre to slow the sun.",
    "The Magic Cask": "A farmer digs up a vessel that multiplies whatever falls inside. Brushes and coins bring prosperity, until the farmer puts his grandfather to work.",
    "Why the Sun and the Moon live in the Sky": "The sun invites his friend water to visit. As the house fills with water and its many creatures, the sun and moon must climb ever higher.",
    "The Two Friends Who Set Off to Travel Round the World": "Two travellers take their families in opposite directions, promising to meet again and discover how far the world extends.",
    "The Cat and the Mouse": "A cat in Kerman makes a show of piety after catching a drunken mouse. The news tempts other mice to approach their old enemy.",
}


def clean(s):
    return " ".join(s.split())


def slug(s):
    ascii_text = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")


def mirror(pg):
    digits = "/".join(str(pg)[:-1])
    return f"{MIRROR}/{digits}/{pg}/{pg}-h"


def fetch(url, path):
    if path.is_file():
        return path
    print(f"Downloading {url}", flush=True)
    request = urllib.request.Request(url, headers={"User-Agent": "KidsTalesAtlas/1.0 (curated research collection)"})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = response.read()
    if not data:
        raise ValueError(f"Empty response for {url}")
    tmp = path.with_suffix(".download")
    tmp.write_bytes(data)
    tmp.replace(path)
    return path


def media_for(pg, title, cache):
    plate = PLATES.get((pg, title))
    if not plate:
        return []
    name, caption, artist = plate
    special = name == "green-willow.jpg"
    source = SCAN if special else f"{mirror(pg)}/images/{name}"
    original = fetch(SCAN_IMAGE if special else source, cache / f"{pg}-{name}")
    outfile = "green-willow.jpg" if special else f"{pg}-{name}"
    destination = ROOT / "public" / "assets" / outfile
    with Image.open(original) as im:
        if im.format != "JPEG":
            raise ValueError(f"Unexpected image {source}")
        if special:
            # The digitized plate was bound sideways with a black mounting border.
            if im.size != (938, 1351):
                raise ValueError("Cornell scan dimensions changed; review the margins")
            im.crop((168, 151, 839, 1147)).transpose(Image.Transpose.ROTATE_270).save(destination, quality=92)
        else:
            destination.write_bytes(original.read_bytes())
    return [dict(file=f"/assets/{outfile}", title=caption, creator=artist,
                 source=source, license=USA_PD, rightsEvidence=SCAN if special else f"https://www.gutenberg.org/ebooks/{pg}")]


def sections(doc, pg):
    headings = doc.xpath("//h1|//h2|//h3")
    if pg == 35853:
        titles = {clean(a.text_content()).upper(): (clean(a.text_content()), a.get("href")[1:])
                  for a in doc.xpath("//table[1]//a[starts-with(@href,'#')]")}
        for h in headings:
            m = re.match(r"^[IVXLCDM]+\s+(.+)$", clean(h.text_content()))
            if m and m[1] in titles:
                title, anchor = titles[m[1]]
                yield h, title, anchor
    elif pg == 29939:
        titles = {clean(t.text_content()).upper(): clean(t.text_content()) for t in doc.xpath("//td[@class='tdlsc']")}
        for h in headings:
            match = re.match(r"^[IVXLCDM]+\s+(.+)$", clean(h.text_content()))
            if h.tag == "h3" and match and match[1] in titles:
                yield h, titles[match[1]], h.xpath(".//a/@id")[0]
    elif pg in [24714, 34655]:
        for h in headings:
            prev = h.getprevious()
            if prev is not None and prev.tag == "h2" and re.fullmatch("[IVXLCDM]+", clean(prev.text_content())):
                yield h, clean(h.text_content()), prev.xpath(".//a/@id")[0]
    elif pg == 7128:
        started = False
        for h in headings:
            title = clean(h.text_content()).rstrip(".")
            if title == "The Lion and the Crane":
                started = True
            if title == "Notes and References":
                break
            if started and h.tag == "h2":
                yield h, title, h.xpath(".//a/@id")[0]
    elif pg == 28932:
        for h in doc.xpath("//div[starts-with(@id,'ch')]/h2[@class='normal']"):
            yield h, clean(h.text_content()), h.getparent().get("id")
    elif pg == 24473:
        for h in doc.xpath("//h1[starts-with(@id,'story')]"):
            yield h, clean(h.text_content()), h.get("id")
    elif pg == 18450:
        for h in headings:
            title = re.sub(r"^[IVX]+\.\s*—\s*", "", clean(h.text_content()))
            if title in HAWAII:
                references = [a.get("href")[1:] for a in doc.xpath("//li/a[starts-with(@href,'#')]")
                              if clean(a.text_content()).rstrip(".") == title]
                yield h, title, references[0] if references else ""


def story_body(h, pg):
    paras = []
    initial = ""
    for block in h.itersiblings():
        if block.tag in ["h1", "h2", "h3", "pre"]:
            break
        if block.tag == "hr" and block.get("class") == "full":
            break
        classes = set((block.get("class") or "").split())
        if classes & {"footnotes", "note", "figure", "divFigure", "figcenter", "footnote", "caption", "subcapt"}:
            continue
        if classes & {"figleft", "figleft1", "figleft2"}:
            initials = block.xpath(".//img/@alt")
            if initials and len(initials[0]) <= 3:
                initial = initials[0]
            continue
        if block.tag != "p" and "poem" not in classes:
            continue
        if pg == 18450 and block.xpath("./span[@class='smallcaps']") and not paras:
            continue
        if "poem" in classes:
            for stanza in block.xpath(".//*[contains(concat(' ',@class,' '),' stanza ')]"):
                paras.append(clean(stanza.text_content()))
            continue
        for im in block.xpath(".//img"):
            alt = im.get("alt", "")
            if len(alt) == 1:
                im.tail = alt + (im.tail or "")
            im.drop_tree()
        paragraph = clean(block.text_content())
        if not paragraph:
            continue
        if "***END OF" in paragraph or "*** END OF" in paragraph:
            break
        if pg == 24473 and paragraph in ["THE SON OF THE SOAP SELLER", "THE KING'S TREASURE", "THE KING AND THE FISHERMAN"]:
            break
        if initial:
            separator = " " if block.text_content().lstrip("\r\n").startswith(("\xa0", " ")) else ""
            paragraph = initial + separator + paragraph
            initial = ""
        paras.append(paragraph)
    return "\n\n".join(paras)


def records_for(pg, cache):
    place, region, genre, book, editor, year = BOOKS[pg]
    file = fetch(f"{mirror(pg)}/{pg}-h.htm", cache / f"{pg}.htm")
    doc = html.fromstring(file.read_bytes())
    # Preserve tails when dropping page numbers, footnotes and their callouts.
    for el in doc.xpath("//*[@class]"):
        if set(el.get("class").split()) & {"pagenum", "noteref", "fnanchor", "footnotes", "footnote", "legend", "figureHead"}:
            el.drop_tree()
    for br in doc.xpath("//br"):
        br.tail = " " + (br.tail or "")
    chapters = list(sections(doc, pg))
    if pg not in [18450,24473]:
        chapters = chapters[:17]
    expected = 10 if pg == 18450 else 4 if pg == 24473 else 17
    if len(chapters) != expected:
        raise ValueError(f"Chapter map changed for {pg}: expected {expected}, found {len(chapters)}")
    if pg != 35853 and str(year) not in clean(doc.text_content())[:18000]:
        raise ValueError(f"Edition date missing from front matter for {pg}")
    sha = hashlib.sha256(file.read_bytes()).hexdigest()
    if sha != REVIEWED_SOURCE_HASHES[pg]:
        raise ValueError(f"Source file changed for {pg}. Review its rights and chapter boundaries before updating the checksum.")
    for h, title, anchor in chapters:
        body = story_body(h, pg)
        if len(body.split()) < 60 or "GUTENBERG EBOOK" in body:
            raise ValueError(f"Invalid narrative boundaries for {pg} / {title}")
        url = f"https://www.gutenberg.org/ebooks/{pg}"
        text_url = f"{mirror(pg)}/{pg}-h.htm" + (f"#{anchor}" if anchor else "")
        yield dict(id=f"pg-{pg}-{slug(title)}", title=title, genre=GENRE_OVERRIDES.get(title, genre), place=place,
                   role="collection region", region=region, language="en",
                   author=HAWAII.get(title, editor), book=book, pg=pg, source=url,
                   textSource=text_url, text=body, year=year, yearEvidence=MET if pg==35853 else f"{mirror(pg)}/{pg}-h.htm",
                   kind="Literary version", rights=USA_PD, rightsEvidence=url, sourceSha256=sha,
                   summary=SUMMARIES.get(title),
                   translator={29939:"Frederick H. Martens",28932:"W. Worster"}.get(pg),
                   media=media_for(pg,title,cache))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir())/"kids-tales-atlas-sources")
    args = parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    records = [r for pg in BOOKS for r in records_for(pg,args.cache)]
    counterparts = {
        "pg-35853-the-star-lovers": "pg-29939-the-herd-boy-and-the-weaving-maiden",
        "pg-29939-the-herd-boy-and-the-weaving-maiden": "pg-35853-the-star-lovers",
    }
    for r in records:
        if r["id"] in counterparts:
            r["related"] = [dict(id=counterparts[r["id"]], type="Shared motif", source=r["textSource"],
                                 description="A celestial river separates the lovers. Birds form a bridge for their reunion.")]
    if len(set(r["id"] for r in records)) != len(records):
        raise ValueError("Duplicate source chapter identity")
    out = ROOT / "data" / "collections.json"
    temp = out.with_suffix(".tmp")
    temp.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n")
    temp.replace(out)
    print(f"{len(records)} literary versions; {sum(bool(r['media']) for r in records)} illustrated records")

if __name__ == "__main__":
    main()
