#!/usr/bin/env python3
"""Rebuild the curated editions from reviewed text boundaries and machine-readable rights.

python3 scripts/editions.py [--cache PATH] [--refresh]
Only the public-domain historical content between the selected headings is copied.
The Gutenberg transcriptions, publisher credits and apparatus remain linked in full.
"""
import argparse
import json
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIRROR = 'https://www.mirrorservice.org/sites/ftp.ibiblio.org/pub/docs/books/gutenberg'
PD = 'Public domain in the USA'
CARROLL_DATES = 'https://www.loc.gov/collections/lewis-carroll-scrapbook/articles-and-essays/timeline/'
FABLE_DATES = 'https://catalogue.bnf.fr/ark:/12148/cb120083695'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir()) / 'world-story-editions-cache')
parser.add_argument('--refresh', action='store_true', help='replace cached sources with current upstream files')
args = parser.parse_args()
args.cache.mkdir(exist_ok=True, parents=True)


def get(name, url):
    path = args.cache / name
    if args.refresh or not path.exists():
        temporary = path.with_suffix(path.suffix + '.part')
        subprocess.run(['curl', '-fLsS', '--max-time', '60', '--retry', '2', url, '-o', str(temporary)], check=True)
        temporary.replace(path)
    return path


def source(pg):
    return f'https://www.gutenberg.org/ebooks/{pg}'


def html_url(pg):
    return f"{MIRROR}/{'/'.join(str(pg)[:-1])}/{pg}/{pg}-h/{pg}-h.htm"


@lru_cache()
def metadata(pg):
    url = f'https://www.gutenberg.org/cache/epub/{pg}/pg{pg}.rdf'
    rdf = ET.parse(get(f'{pg}.rdf', url)).getroot()
    identifier = '{http://www.w3.org/1999/02/22-rdf-syntax-ns#}about'
    ebook = rdf.find(f"{{*}}ebook[@{identifier}='ebooks/{pg}']")
    if ebook is None or ebook.findtext('{*}rights') != PD + '.':
        raise ValueError(f'{pg}: rights evidence missing or changed')
    return {'title': ebook.findtext('{*}title'), 'language': ebook.findtext('{*}language/{*}Description/{*}value'),
            'translator': ebook.findtext('{*}trl/{*}agent/{*}name'), 'license': PD, 'rightsEvidence': url}


class TextBlocks(HTMLParser):
    """Discard scan pagination, preserve paragraphs, poetry line breaks and headings."""
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if self.skip:
            if tag not in ('br', 'img', 'hr', 'wbr', 'input', 'meta', 'link'):
                self.skip.append(tag)
            return
        if set(attrs.get('class', '').split()).intersection({'pagenum', 'pageNum', 'tocReturn', 'pageref'}):
            self.skip.append(tag)
        elif tag == 'img' and re.fullmatch(r'[A-Za-z]', attrs.get('alt', '')):
            self.parts.append(attrs['alt'])
        elif tag == 'br':
            self.parts.append('\n')
        elif tag in ('p', 'div', 'h2', 'h3', 'h4', 'h5', 'hr'):
            self.parts.append('\n\n')

    def handle_endtag(self, tag):
        if self.skip:
            if self.skip[-1] == tag:
                self.skip.pop()
        elif tag in ('p', 'div', 'h2', 'h3', 'h4', 'h5'):
            self.parts.append('\n\n')

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(re.sub(r'\s+', ' ', data))

    def result(self):
        value = re.sub(r'[ \t]+', ' ', ''.join(self.parts))
        value = re.sub(r' *\n *', '\n', value)
        return re.sub(r'\n{3,}', '\n\n', value).strip()


def plain(html):
    blocks = TextBlocks()
    blocks.feed(html)
    return blocks.result()


@lru_cache()
def document(pg):
    metadata(pg)
    raw = get(f'{pg}.htm', html_url(pg)).read_bytes()
    encoding = re.search(rb'charset=["\']?([\w-]+)', raw[:1200], re.I)[1].decode()
    return raw.decode(encoding)


def section(pg, title, *, until=None, next_heading=False, include_heading=False):
    html = document(pg)
    headings = list(re.finditer(r'<(h[1-5])\b[^>]*>(.*?)</\1>', html, re.I | re.S))
    found = [i for i, h in enumerate(headings) if ' '.join(plain(h[2]).split()) == title]
    if len(found) != 1:
        raise ValueError(f'{pg}: heading changed: {title}')
    i = found[0]
    start = headings[i].start() if include_heading else headings[i].end()
    if next_heading:
        end = headings[i + 1].start()
    else:
        match = re.search(until, html[start:], re.I | re.S)
        if not match:
            raise ValueError(f'{pg}: missing end boundary for {title}')
        end = start + match.start()
    text = plain(html[start:end])
    if len(text) < 75 or 'GUTENBERG EBOOK' in text.upper():
        raise ValueError(f'{pg}: invalid text boundary')
    return text


def plate(pg, name, title, creator):
    metadata(pg)
    url = html_url(pg).rsplit('/', 1)[0] + '/images/' + name
    path = get(f'{pg}-{name}', url)
    if not path.read_bytes().startswith((b'\xff\xd8\xff', b'\x89PNG')):
        raise ValueError(f'{url}: unexpected media')
    file = 'pg' + str(pg) + '-' + name
    target = ROOT / 'public/assets' / file
    shutil.copyfile(path, target)
    return dict(file='/assets/' + file, title=title, creator=creator, source=url, book=metadata(pg)['title'], pg=pg, license=PD,
                rightsEvidence=metadata(pg)['rightsEvidence'])


def record(pg, identifier, title, genre, place, role, region, author, text, year, evidence, kind='Original work', **extra):
    return dict(id=identifier, title=title, genre=genre, place=place, role=role, region=region,
                author=author, text=text, year=year, yearEvidence=evidence, kind=kind,
                book=metadata(pg)['title'], language=metadata(pg)['language'], source=source(pg), pg=pg,
                rights=PD, rightsEvidence=metadata(pg)['rightsEvidence'], **extra)


end_ebook = r'<div[^>]*>\s*\*\*\* END OF'
alice = record(11, 'alice-in-wonderland', 'Alice’s Adventures in Wonderland', "Children’s literature", 'United Kingdom',
               'origin', 'Europe', 'Lewis Carroll', section(11, 'CHAPTER I. Down the Rabbit-Hole', until=end_ebook, include_heading=True),
               1865, CARROLL_DATES, originalTitle='Alice’s Adventures in Wonderland',
               summary='Alice follows a hurried white rabbit underground. Changes of size, a trial and the logic of a dream shape her journey through Wonderland.',
               settingEra='Fictional world', translations=[],
               media=[plate(19778, 'p001.png', 'Opening illustration in the German edition', 'John Tenniel')])
for pg, heading, end, translator in [
    (19778, 'Erstes Kapitel.', r'<pre>', 'Antonie Zimmermann'),
    (55456, 'CHAPITRE PREMIER. AU FOND DU TERRIER.', r'<p class="center br">LONDRES', 'Henri Bué')
]:
    info = metadata(pg)
    credited = ' '.join(reversed(info['translator'].split(', ')))
    assert credited == translator, (pg, credited)
    alice['translations'].append(dict(pg=pg, language=info['language'], title=info['title'], translator=translator,
                                     year=1869, publication_date='1869', source=source(pg), license=PD,
                                     rightsEvidence=info['rightsEvidence'],
                                     text=section(pg, heading, until=end, include_heading=True)))

sequel = record(12, 'through-the-looking-glass', 'Through the Looking-Glass', "Children’s literature", 'United Kingdom', 'origin',
                'Europe', 'Lewis Carroll', section(12, 'CHAPTER I. Looking-Glass House', until=end_ebook, include_heading=True),
                1871, CARROLL_DATES, settingEra='Fictional world',
                summary='Alice steps through the drawing-room mirror into a world arranged like a chessboard.',
                related=[dict(id=alice['id'], type='sequel to', description='Lewis Carroll’s second Alice novel.',
                              source='https://www.loc.gov/collections/lewis-carroll-scrapbook/articles-and-essays/essay/')])
alice['related'] = [dict(id=sequel['id'], type='followed by', description='Alice returns in the 1871 Looking-Glass story.',
                         source=CARROLL_DATES)]
works = [alice, sequel]
works.append(record(74, 'tom-sawyer', 'The Adventures of Tom Sawyer', 'Classic literature', 'United States',
                    'literary tradition', 'North America', 'Mark Twain',
                    section(74, 'PREFACE', until=end_ebook, include_heading=True), 1876,
                    'https://www.loc.gov/nls/new-materials/book-lists/best-american-fiction-early-period/',
                    locations=[dict(place='Missouri', role='setting')], summary='Tom grows up along the Mississippi River in Missouri. A midnight visit to a graveyard carries him beyond the boundaries of his boyhood games.'))
works.append(record(56550, 'popol-vuh-spence', 'The First Book of the Popol Vuh (Spence’s account)', 'Myth', 'Guatemala',
                    'literary tradition', 'Central America', 'Lewis Spence',
                    section(56550, 'The First Book', next_heading=True), 1908, html_url(56550), kind='Literary version',
                    summary='An excerpt from Lewis Spence’s 1908 English account of Kʼicheʼ Maya creation narratives. Spence recounts the making of the earth and early attempts to create humanity.'))
works.append(record(20916, 'sinbad-the-voyager', 'The Story of Sinbad the Voyager', 'Folk tale', 'Baghdad', 'setting', 'Middle East',
                    'Kate Douglas Wiggin and Nora Archibald Smith (editors)',
                    section(20916, 'THE STORY OF SINBAD THE VOYAGER', until=r'<pre>'), 1909, html_url(20916), kind='Literary version',
                    locations=[dict(place='Basra', role='setting')], summary='In Baghdad, a porter hears Sinbad recount seven voyages. This English telling appears in the 1909 illustrated Arabian Nights edited by Wiggin and Smith.',
                    media=[plate(20916,'illus14.jpg','Sinbad in the valley, from his second voyage','Maxfield Parrish')]))

for title in ['The Fox and the Grapes', 'The Goose That Laid the Golden Eggs', 'The Cat and the Mice', 'The Fox and the Crow',
              'The Wolf and the Lamb', 'The Lion and the Mouse', 'The Crow and the Pitcher', 'The North Wind and the Sun']:
    text = section(11339, title.upper(), next_heading=True)
    filename = {'The Fox and the Crow':'036.jpg','The North Wind and the Sun':'048.jpg'}.get(title)
    works.append(record(11339, 'aesop-' + title.lower().replace(' ', '-'), title, 'Fable', 'Greece', 'literary tradition', 'Europe',
                        'Aesop (traditional attribution) · V. S. Vernon Jones (translator)', text, 1912, html_url(11339),
                        kind='Literary version', media=[plate(11339, filename, title, 'Arthur Rackham')] if filename else []))

for title in ['La Cigale et la Fourmi', 'Le Corbeau et le Renard', 'Le Renard et la Cigogne']:
    works.append(record(17941, 'lafontaine-' + title.lower().replace(' ', '-'), title, 'Fable', 'France', 'origin', 'Europe',
                        'Jean de La Fontaine', section(17941, title, next_heading=True), 1668, FABLE_DATES, originalTitle=title))

works.append(record(1727, 'the-odyssey', 'The Odyssey', 'Epic', 'Greece', 'literary tradition', 'Europe',
                    'Homer (traditional attribution)', section(1727, 'BOOK I', next_heading=True), None,
                    'https://www.metmuseum.org/essays/greek-gods-and-religious-practices',
                    kind='Excerpt', period='Classical antiquity', originalLanguage='grc', translator='Samuel Butler',
                    summary='Book I in Samuel Butler’s English prose translation. The Greek epic is usually dated to around the eighth century BCE. While Odysseus is held far from Ithaca, Athena visits his son Telemachus.'))
works.append(record(1000, 'divina-commedia', 'La Divina Commedia', 'Epic', 'Italy', 'literary tradition', 'Europe',
                    'Dante Alighieri', section(1000, 'Inferno Canto I', next_heading=True), None,
                    'https://www.torch.ox.ac.uk/node/2027236', kind='Excerpt', period='Medieval',
                    originalTitle='La Divina Commedia', originalLanguage='it',
                    summary='The opening canto of Inferno in Italian, from the Gutenberg edition of Dante’s complete poem. Written in the early fourteenth century, it opens in a dark wood where the pilgrim meets Virgil.'))
works.append(record(2000, 'don-quijote', 'Don Quijote de la Mancha', 'Classic literature', 'Spain', 'origin', 'Europe',
                    'Miguel de Cervantes Saavedra',
                    section(2000, 'Capítulo primero. Que trata de la condición y ejercicio del famoso hidalgo don Quijote de la Mancha',
                            next_heading=True), 1605,
                    'https://cervantes.bne.es/es/colecciones/impresos-antiguos/ingenioso-hidalgo-don-quijote-mancha',
                    kind='Excerpt', period='Early modern', originalTitle='El ingenioso hidalgo don Quijote de la Mancha', originalLanguage='es',
                    summary='Chapter I of the first part, in Spanish from Gutenberg’s Don Quijote. A reader of romances in La Mancha gathers armour, names his horse and resolves to become a knight.'))
works.append(record(52894, 'el-rey-burgues', 'El rey burgués', 'Short story', 'Nicaragua', 'literary tradition', 'Central America',
                    'Rubén Darío', section(52894, 'EL REY BURGUÉS (CANTO ALEGRE)', until=r'<div class="ptlft">'), 1887,
                    'https://www.memoriachilena.gob.cl/archivos2/pdfs/mc0031326.pdf#page=62',
                    originalTitle='El rey burgués', locations=[dict(place='Chile', role='origin',
                        source='https://www.memoriachilena.gob.cl/602/w3-article-3700.html')],
                    summary='Nicaraguan author Rubén Darío wrote this story during his years in Chile. A king with a taste for art meets a poet. First published in a Chilean newspaper in 1887, the story later appeared in Azul….'))

egypt = document(15932)
start = egypt.index('<p>"A certain servant of wise understanding hath said')
end = egypt.index('<p class="return">', egypt.index('<p>Here endeth [The Story of the Shipwrecked Traveller]', start))
works.append(record(15932, 'the-shipwrecked-traveller', 'The Story of the Shipwrecked Traveller', 'Folk tale',
                    'Egypt', 'literary tradition', 'Africa', 'Anonymous · E. A. Wallis Budge (translator)',
                    plain(egypt[start:end]), None,
                    'https://www.ucl.ac.uk/museums-static/digitalegypt/literature/midegsummaries.html',
                    kind='Excerpt', period='Ancient civilizations', originalLanguage='egy', translator='E. A. Wallis Budge',
                    summary='A shipwreck survivor tells of his meeting with a serpent on an island. The story survives on a Middle Kingdom papyrus. This reading is the narrative excerpt from E. A. Wallis Budge’s The Literature of the Ancient Egyptians.'))

for work in works:
    if not work['language']:
        raise ValueError(f"Missing text language in RDF for {work['pg']}")
for item in [alice, *alice['translations']]:
    assert len(item['text']) > 100000, 'truncated Alice edition'
path = ROOT / 'data/editions.json'
temporary = path.with_suffix('.json.part')
temporary.write_text(json.dumps(works, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
temporary.replace(path)
print(f'{len(works)} works, {len(alice["translations"])} translations, {sum(len(w.get("media", [])) for w in works)} plates')
