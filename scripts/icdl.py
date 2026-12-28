"""Rebuild a reviewed, bounded selection from public ICDL bibliographic pages.

python3 scripts/icdl.py [--cache directory]
Read catalog metadata and the scan sequence from each book index.
"""
import argparse
import html
import json
import re
import time
from datetime import date
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://www.childrenslibrary.org/library/"
SELECTED = """
___otog_00350001 abdmfal_00590001 abunuwa_00460003 afrgard_00500351 amagold_00900170 anzkapa_00200006
bagcray_00200028 bangoin_01060021 bangoin_01060025 bolhour_00900043 brachri_00870663 carapal_01040002
chatell_01060090 corcant_01040019 darmarg_01040021 dicchri_00150080 gitonga_00460005 hosdrop_00500350
isaatan_00510036 ivnwhtp_00330001 kibofuc_00460015 kotmyan_00500359 lovbajk_00040019 lvvlitt_00330002
marlafa_00510009 maymund_00510055 nlskttn_00140002 nlsttrs_00270003 nyafrom_00900033 osakonc_01140002
pebcuen_00510056 rivanga_00370015 sancuan_00160020 semcarn_00330003 shaoldw_01010011 soblttr_00330004 takspri_01140001
tansonm_00020008 tiwflyi_01060017 veichin_00900009 vilangp_00370004 vizangi_00370014 vtzazas_00040003 zubnaji_00040027
""".split()
LANG = {"Kiswahili":"sw","Dari":"prs","Pashto":"ps","English":"en","Maori":"mi","Māori":"mi",
    "Español":"es","Quechua":"qu","Filipino / Tagalog":"tl","Hindi":"hi","Persian / Farsi":"fa",
    "Rarotongan":"rar","hrvatski":"hr","Монгол":"mn","Русский":"ru","Russian":"ru","عربى":"ar","日本語":"ja"}
COUNTRY = {"Hrvatska":"Croatia","Монгол":"Mongolia","Perú":"Peru","México":"Mexico","Россия":"Russia",
    "日本":"Japan","سوريا":"Syria","Tanzania":"United Republic of Tanzania","Autearoa":"New Zealand","Aotearoa":"New Zealand"}
# Editorial descriptions and explicit settings derived from the catalog abstracts.
NOTES = {
 "abunuwa":("Three illustrated episodes follow an East African trickster as he takes on the wealthy.", []),
 "abdmfal":("A king seizes a poor woodcutter's property in his pursuit of beautiful things.", []),
 "gitonga":("A seller of miraa from Meru features in a series of comic adventures.", ["Kenya"]),
 "kibofuc":("A birthday balloon lifts a girl over Kenya, bringing elephants and monkeys into view.", ["Kenya"]),
 "shaoldw":("An old woman who has never seen an eagle tries to make it look more like the birds she knows.", []),
 "bagcray":("Wira's family searches the shore for shellfish together.", []),
 "anzkapa":("A kiwi named Kapai practices counting in two languages.", []),
 "darmarg":("A princess wants a star for her brooch in the story told to Margarita.", []),
 "carapal":("A Caribbean lagoon in Nicaragua holds a pirate treasure and a supernatural secret.", ["Nicaragua"]),
 "corcant":("Household games, rainy days and garden animals fill this collection of poems.", []),
 "sancuan":("A discovery awaits a nine-year-old boy growing up in the desert.", []),
 "isaatan":("Four stories use encounters with animals to pose moral questions.", []),
 "pebcuen":("A sprite named Huaralín intervenes in the lives of children and their elders.", []),
 "maymund":("Santiago's account of school, family and festivals introduces daily life in the Peruvian Andes.", ["Peru"]),
 "marlafa":("Animal fables recount conversations and conflicts passed on through Quechua oral storytelling.", []),
 "rivanga":("A bitter gourd envies the colours and flavours of its vegetable neighbours.", []),
 "vizangi":("A black kitten called Ignacia faces rejection because of the colour of her fur.", []),
 "vilangp":("A grandmother is remembered for her courage and her unusual hair.", []),
 "chatell":("Questions invite readers to identify and talk about colours.", []),
 "tiwflyi":("An early-reading primer from India.", []),
 "bangoin_01060021":("A little girl is in a hurry to get home.", []),
 "bangoin_01060025":("Two siblings visit a bookshop to choose what they will read.", []),
 "nlsttrs":("Sione tries to pull an enormous taro out of his garden.", []),
 "hosdrop":("A tiny elephant arrives with the rain and helps those it meets before the wind returns.", []),
 "afrgard":("Samin meets a butterfly that offers to become her hairpin.", []),
 "kotmyan":("A child tries to care for a tiny ant with a stomachache.", []),
 "vtzazas":("Antuntun is a boy with an inventive streak and a taste for boasting.", []),
 "lovbajk":("Two kings hope to marry Sigismunda, whose heart belongs to a baker's apprentice.", []),
 "zubnaji":("A centipede shares her many dancing shoes with friends.", []),
 "bolhour":("Magic makes a twenty-fifth hour in the day for children who want to visit the world of stories.", []),
 "nyafrom":("An introduction to letters pairs the alphabet with animals and plants.", []),
 "amagold":("A Mongolian tale follows the adventures of a princess named Altan.", []),
 "veichin":("An illustrated introduction to the lives of animals.", []),
 "ivnwhtp":("A travelling organ player and a young acrobat face a wealthy family's demand for their performing dog.", []),
 "semcarn":("A bilingual collection of humorous poems set to music.", []),
 "soblttr":("A poet and a cow exchange letters about village life, dreams and friendship.", []),
 "lvvlitt":("Children's poems bring toy animals, a toy truck and imaginary adventures together.", []),
 "tansonm":("A volume in a series of historical stories.", []),
 "___otog":("A picture book gathers illustrated scenes from seven fairy tales.", []),
 "osakonc":("Insects take on human personalities in stories about their habits.", []),
 "dicchri":("Ghostly visitors confront Ebenezer Scrooge on Christmas Eve.", []),
 "brachri":("A Christmas Eve dream prompts the narrator to reflect on memory and mortality.", []),
}
TAXONOMIES = {"shape":"shape","format":"format","genre":"genre","character":"character","fiction":"reality"}


def normalized(s):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", s)).split())


def field(page, key):
    match = re.search(r"(?:<br>|^)" + re.escape(key) + r":\s*([^<\n]+)", page, re.M)
    return normalized(match[1]) if match else None


def get_index(page):
    return [(u, normalized(t)) for u, t in re.findall(r"<li>\s*<a href=['\x22]([^'\x22]+)['\x22][^>]*>(.*?)</a>", page, re.I)]


def get_isbn13(value):
    s = re.sub(r"[-\s]", "", value or "").upper()
    if re.fullmatch(r"\d{9}[\dX]", s):
        if sum((10-i)*(10 if c=="X" else int(c)) for i,c in enumerate(s)) % 11:
            return None
        s = "978"+s[:9]
    if not re.fullmatch(r"97[89]\d{9,10}",s):
        return None
    check = str(-sum(int(n)*(1 if i%2==0 else 3) for i,n in enumerate(s[:12])) % 10)
    return s[:12]+check if len(s)==12 or s[12]==check else None


def build(cache):
    def read(path):
        if not re.fullmatch(r"(?:books/[a-z_]/[a-z_0-9]+/(?:book/)?index|[a-z0-9_]+)\.html",path):
            raise ValueError("Outside catalog: "+path)
        f=cache/path.replace("/","-")
        if not f.exists():
            time.sleep(.3)
            with urlopen(Request(BASE+path,headers={"User-Agent":"KidsTalesAtlas/2 (selected catalog metadata)"}),timeout=30) as res:
                f.write_bytes(res.read())
        return f.read_text(encoding="utf-8")
    selected = {f"books/{key[0]}/{key}/index.html":key for key in SELECTED}
    facets = {key:{} for key in SELECTED}
    for source, name in TAXONOMIES.items():
        for url, label in get_index(read("books_by_"+source+".html")):
            if name=="reality":
                label={"True Books":"Non-fiction","Make Believe Books":"Fiction"}.get(label,label)
            for path, _ in get_index(read(url)):
                if path in selected:
                    facets[selected[path]].setdefault(name,[]).append({"value":label,"evidence":BASE+url})
    records=[]
    for path, key in selected.items():
        page=read(path)
        if not re.search("not authorizing you or anyone else to further redistribute",page):
            raise ValueError("Verify updated rights on "+key)
        reader=re.search(r"<a href='([^']+)'\s*>\s*Read with ICDL Reader",page)[1]
        if reader!="book/index.html":
            raise ValueError("Unrecognized reader for "+key)
        reader=urljoin(BASE+path,reader)
        index_path=path.replace("/index.html","/book/index.html")
        index=read(index_path)
        scans=re.findall(r"<img src='images/"+re.escape(key)+r"-(\d+)-thumb20-mini\.jpg'",index)
        if not scans or scans != [f"{n:04d}" for n in range(1,len(scans)+1)]:
            raise ValueError("Unrecognized page sequence for "+key)
        title=normalized(re.search(r"Title:\s*<b>(.*?)</b>",page,re.S)[1])
        source_date=field(page,"Published")
        digits=(source_date or "").strip("[]")
        # Preserve non-Gregorian and ambiguous dates verbatim. Do not mark the
        # first printing date from the publication year of a later edition.
        year=int(digits) if re.fullmatch(r"\d{4}",digits) and 1500<=int(digits)<=2099 else None
        country=field(page,"Published in").split(":::")
        language_labels=field(page,"Language").split(":::")
        credits=[]
        for line in re.findall(r"<li>([^\n]+)",page[page.find("Created by:"):].split("</ul>")[0]):
            name,roles=normalized(line).rstrip(")").rsplit(" (",1)
            credits.append({"name":name,"roles":roles.split(":::")})
        summary,settings=NOTES.get(key,NOTES.get(key.split("_")[0] if not key.startswith("___") else key[:-9],(None,[])))
        cover=re.search(r"<img src='(book/images/[^']+)'",page)
        types=facets[key]
        detail_genres=(field(page,"Genre") or "").split(":::")
        if not types.get("genre") and detail_genres[0]:
            types["genre"]=[{"value":genre,"evidence":BASE+path} for genre in detail_genres]
        if not types.get("reality") and field(page,"Type"):
            types["reality"]=[{"value":field(page,"Type"),"evidence":BASE+path}]
        records.append(dict(key=key,title=title,alternativeTitles=title.split(" = ") if " = " in title else [],
            originalTitle=None,contributors=credits,languageLabels=language_labels,languages=[LANG[l] for l in language_labels],
            summary=summary,publisher=field(page,"Publisher"),year=year,sourceDate=source_date,
            sourceIsbn=field(page,"ISBN"),isbn13=get_isbn13(field(page,"ISBN")),
            publicationPlaces=[COUNTRY.get(v,v) for v in country],settings=settings,facets=types,
            source=BASE+path,reader=reader,coverReference=urljoin(BASE+path,cover[1]) if cover else None,
            pageCount=len(scans), reuse="link-only",
            checkedOn=date.fromtimestamp((cache/index_path.replace("/","-")).stat().st_mtime).isoformat()))
    language_page=read("books_by_language.html")
    counts=[dict(label=normalized(label),count=int(n),url=BASE+url)
        for url,label,n in re.findall(r"<li><a href='([^']+)'>(.*?)</a>\s*\((\d+)\)",language_page)]
    if len(counts)<70:raise ValueError("Language index structure changed")
    return records,dict(source=BASE+"books_by_language.html",scope="ICDL index categories, including multilingual editions",categories=counts)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,default=ROOT/".local/icdl-cache")
    args=parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    for name,data in zip(["icdl","icdl-languages"],build(args.cache)):
        target=ROOT/"data"/(name+".json")
        temp=target.with_suffix(".tmp")
        temp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        temp.replace(target)
