"""Prepare WGS84 GeoJSON and an offline place registry. Uses Python's standard library."""
import argparse
import hashlib
import json
import math
import re
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
REVISION = "9380cca83db5f9aef52d5e762765100745f84b27"
FILE = "geojson/ne_110m_admin_0_countries.geojson"
NE_URL = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{REVISION}/{FILE}"
NE_SOURCE = f"https://github.com/nvkelso/natural-earth-vector/blob/{REVISION}/{FILE}"
NE_SHA256 = "6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f"
SPARQL = "https://query.wikidata.org/sparql"
SPECIAL = {
    "Q1530": ("Baghdad", "Iraq", "Middle East", 33.315277777, 44.366111111, []),
    "Q48195": ("Basra", "Iraq", "Middle East", 30.515, 47.81, []),
    "Q1581": ("Missouri", "United States", "North America", 38.5, -92.5, []),
    "Q21": ("England", "United Kingdom", "Europe", 53.0, -1.0, []),
    "Q782": ("Hawaiʻi", "United States", "Oceania", 21.5, -158.0, ["Hawaii", "Hawai'i"]),
}


def read_url(url):
    request = Request(url, headers={"User-Agent": "KidsTalesAtlas/1.0 (geographic reference data)"})
    with urlopen(request, timeout=45) as response:
        return response.read()


def place_point(qid, name, country, region, lat, lon, source, aliases):
    if not math.isfinite(lat) or not math.isfinite(lon) or abs(lat) > 90 or abs(lon) > 180:
        raise ValueError(f"Invalid coordinates for {name}")
    return dict(id=qid, wikidata_id=qid if re.fullmatch(r"Q[1-9][0-9]*", qid) else None,
                name=name, country=country, region=region, latitude=lat, longitude=lon,
                source_url=source, alternative_names=sorted(set(aliases) - {name}))


def wikidata_points():
    values = " ".join("wd:" + qid for qid in SPECIAL)
    query = f"SELECT ?place ?coordinate WHERE {{ VALUES ?place {{ {values} }} ?place wdt:P625 ?coordinate }}"
    url = SPARQL + "?" + urlencode({"query": query, "format": "json"})
    rows = json.loads(read_url(url))["results"]["bindings"]
    points = {}
    for row in rows:
        qid = row["place"]["value"].rsplit("/", 1)[-1]
        match = re.fullmatch(r"Point\(([-.\d]+) ([-.\d]+)\)", row["coordinate"]["value"])
        if qid not in SPECIAL or not match or qid in points:
            raise ValueError(f"Ambiguous or unexpected Wikidata location: {qid}")
        lon, lat = map(float, match.groups())
        points[qid] = (lat, lon)
    if set(points) != SPECIAL.keys():
        raise ValueError("Wikidata did not return every requested location")
    return points


def rounded_coordinates(values):
    if isinstance(values[0], (int, float)):
        return [round(x, 4) for x in values]
    return [rounded_coordinates(child) for child in values]


def write_snapshot(path, obj):
    path.parent.mkdir(exist_ok=True, parents=True)
    with path.with_suffix(".tmp").open("w", encoding="utf-8") as file:
        json.dump(obj, file, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        file.write("\n")
    path.with_suffix(".tmp").replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="Use local Natural Earth source with the pinned checksum")
    parser.add_argument("--wikidata", action="store_true", help="Refresh the supplementary places via SPARQL")
    args = parser.parse_args()
    raw = args.input.read_bytes() if args.input else read_url(NE_URL)
    if hashlib.sha256(raw).hexdigest() != NE_SHA256:
        raise ValueError("Natural Earth checksum differs from the reviewed version")
    features, places = [], []
    for f in json.loads(raw)["features"]:
        p = f["properties"]
        qid = p["WIKIDATAID"]
        if not re.fullmatch(r"Q[1-9]\d*", qid or ""):
            qid = f"ne-{p['NE_ID']}"
        name = "United States" if p["ADM0_A3"] == "USA" else p["ADMIN"]
        lon, lat = p["LABEL_X"], p["LABEL_Y"]
        aliases = [p[k] for k in ("NAME", "NAME_EN", "ISO_A2_EH", "ISO_A3_EH") if p[k] and p[k] != "-99"]
        country = p["SOVEREIGNT"] if p["TYPE"] == "Dependency" else name
        places.append(place_point(qid, name, country, p["SUBREGION"], lat, lon, NE_SOURCE, aliases))
        props = {"id": qid, "name": name, "iso2": p["ISO_A2_EH"], "iso3": p["ISO_A3_EH"],
                 "longitude": lon, "latitude": lat}
        geometry = f["geometry"]
        features.append({"type": "Feature", "id": qid, "properties": props,
                         "geometry": {"type": geometry["type"], "coordinates": rounded_coordinates(geometry["coordinates"])}})
    fresh = wikidata_points() if args.wikidata else {}
    for qid, (name, country, region, lat, lon, aliases) in SPECIAL.items():
        lat, lon = fresh.get(qid, (lat, lon))
        places.append(place_point(qid, name, country, region, lat, lon, f"https://www.wikidata.org/wiki/{qid}", aliases))
    if len(places) != len({p["id"] for p in places}):
        raise ValueError("Unexpected duplicate place identity")
    write_snapshot(ROOT / "data/places.json", sorted(places, key=lambda p: p["name"]))
    write_snapshot(ROOT / "public/assets/world.json", {"type": "FeatureCollection", "features": features})
    print(f"{len(features)} country geometries, {len(places)} place records")


if __name__ == "__main__":
    main()
