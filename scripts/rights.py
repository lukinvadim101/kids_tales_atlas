"""Refresh the US copyright evidence for named Project Gutenberg book IDs."""
import argparse
import fcntl
import json
import logging
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from time import sleep
from urllib.request import Request, urlopen
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data/rights.json"
NS = {"pg": "http://www.gutenberg.org/2009/pgterms/", "dct": "http://purl.org/dc/terms/",
      "rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#"}


def verify(book):
    url = f"https://www.gutenberg.org/cache/epub/{book}/pg{book}.rdf"
    request = Request(url, headers={"User-Agent": "KidsTalesAtlas/1.0 (per-book catalog RDF)"})
    with urlopen(request, timeout=45) as response:
        catalog = ElementTree.parse(response)
    record = catalog.find(f"./pg:ebook[@rdf:about='ebooks/{book}']", NS)
    if record is None:
        raise ValueError(f"Missing matching catalog ID {book}")
    declarations = [el.text.strip().rstrip(".") for el in record.findall("dct:rights", NS) if el.text]
    if declarations != ["Public domain in the USA"]:
        raise ValueError(f"Unsupported or missing rights for ebook {book}: {declarations}")
    return {"status": declarations[0], "evidence": url, "checked": datetime.now(timezone.utc).date().isoformat()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("books", type=int, nargs="+")
    args = parser.parse_args()
    if any(book <= 0 for book in args.books):
        parser.error("Every ebook ID must be positive")
    failures, verified = [], {}
    for book in dict.fromkeys(args.books):
        try:
            verified[str(book)] = verify(book)
            logging.info("Verified ebook %s", book)
        except (OSError, ElementTree.ParseError, ValueError) as error:
            logging.error("ebook %s: %s", book, error)
            failures.append(str(book))
        sleep(0.4)
    # Merge concurrent disjoint checks under a stable directory lock. Atomically
    # remove a stale permission if its refresh failed; the importer then fails closed.
    import os
    with tempfile.NamedTemporaryFile(mode="w", dir=OUTPUT.parent, delete=False, encoding="utf-8") as tmp:
        tmp_path = Path(tmp.name)
        directory = os.open(OUTPUT.parent, os.O_RDONLY)
        try:
            fcntl.flock(directory, fcntl.LOCK_EX)
            all_books = json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {}
            for book in failures:
                all_books.pop(book, None)
            all_books.update(verified)
            json.dump(all_books, tmp, indent=2, ensure_ascii=False, sort_keys=True)
            tmp.write("\n")
            tmp.flush()
            tmp_path.replace(OUTPUT)
        finally:
            os.close(directory)
            tmp_path.unlink(missing_ok=True)
    print(f"Verified {len(verified)} books, {len(failures)} failed")
    raise SystemExit(bool(failures))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    main()
