import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { bibleBook, titleKey } from "./bloom-selection.mjs";
import { loadCatalog } from "../catalog/index.mjs";

const root = new URL("../dist/", import.meta.url);
const read = name => readFile(new URL(name, root), "utf8");
const exported = JSON.parse(await read("catalog.json"));
const { groupPlaces } = await import("../dist/js/map.js");
const russianCollection = exported.books.filter(book => book.source_id === "togda");
const pins = groupPlaces(russianCollection);
assert.deepEqual([...pins.keys()], ["Russia"]);
assert.equal(pins.get("Russia").workIds.size, russianCollection.length);
const places = groupPlaces([
  {id:"a", places:[{country:"A", longitude:1, latitude:2}, {country:"A", longitude:3, latitude:4}]},
  {id:"b", places:[{country:"A", longitude:1, latitude:2}, {country:"B", longitude:3, latitude:4}]},
]);
assert.deepEqual([...places.get("A").workIds], ["a", "b"]);
assert.deepEqual([...places.get("B").workIds], ["b"]);
assert.equal(groupPlaces([]).size, 0);
const { imageRequest, readLines } = await import("../dist/js/ocr.js");
const { reviewedReading } = await import("../dist/js/editions.js");
const { scanPageUrl } = await import("../dist/js/scan-page.js");
const { yearCounts } = await import("../dist/js/years.js");
assert.deepEqual(yearCounts([
  {yearFrom:1946, yearTo:1948}, {yearFrom:1948}, {yearFrom:null, yearTo:null},
], 1945, 1949), [0, 1, 1, 2, 0]);
const icdl = exported.books.filter(book => book.source_id === "icdl");
const cards = JSON.parse(await readFile(new URL("../data/icdl-details.json", root), "utf8"));
for (const book of icdl) {
  const card = cards[book.id.slice(5)];
  assert.deepEqual(book.genres, card.Genre?.split(":::") ?? []);
}
const japanese = icdl.find(book => book.id === "icdl-___kint_00350005");
assert.deepEqual(japanese.genres, ["Action Adventure", "Folk and Fairy Tales"]);
const kintaro = {
  ...japanese, source_identifier:japanese.id.slice(5),
  original_url:new URL("book/index.html", japanese.source_url).href,
};
const fifth = scanPageUrl(kintaro, 5);
const reading = reviewedReading(fifth, "ja");
assert.match(reading.ja, /^ハッケヨイ\nハッケヨイ[\s\S]*きつねにかったぞ/);
assert.match(reading.ru, /победил лису/);
assert.match(reading.en, /red persimmon/);
assert.match(reading.es, /caqui rojo/);
assert.equal(reviewedReading(fifth, "ru"), undefined);
assert.equal(reviewedReading(scanPageUrl(kintaro, 6), "ja"), undefined);
const { cleanOutput, forTranslation, openTranslator, translateOnline } = await import("../dist/js/text.js");
// No real language packs or MyMemory quota needed for the routing checks.
const fetchOriginal = globalThis.fetch;
const controller = new AbortController();
let requests = 0, created = 0;
try {
  globalThis.fetch = async () => {
    requests++;
    return Response.json({ responseStatus:200, responseData:{ translatedText:"red" } });
  };
  const runTranslation = () => translateOnline("Hi", "en", "es", controller.signal);
  assert.equal(await runTranslation(), "red");
  globalThis.Translator = {
    availability:async () => "downloadable",
    create:async ({sourceLanguage, targetLanguage, signal}) => {
      created++;
      assert.equal(sourceLanguage, "en");
      assert.equal(targetLanguage, "es");
      assert.equal(signal, controller.signal);
      return {translate:async text => text === "Hi" ? "Hola" : "Adiós", destroy() {}};
    },
  };
  const pack = await openTranslator("en", "es", controller.signal, () => {});
  assert.equal(await translateOnline("Hi\n\nBye", "en", "es", controller.signal, pack), "Hola\n\nAdiós");
  globalThis.Translator.availability = async () => "available";
  assert.equal(await runTranslation(), "Hola");
  assert.equal(requests, 1);
  globalThis.Translator.availability = async () => "unavailable";
  assert.equal(await runTranslation(), "red");
  assert.equal(created, 2);
  globalThis.Translator.availability = async () => "available";
  globalThis.Translator.create = async () => { throw Error("download blocked"); };
  assert.equal(await runTranslation(), "red");
  pack.translate = async () => { controller.abort(); throw Error("cancelled"); };
  await assert.rejects(translateOnline("Hi", "en", "es", controller.signal, pack), {name:"AbortError"});
  assert.equal(requests, 3);
} finally {
  globalThis.fetch = fetchOriginal;
  delete globalThis.Translator;
}
const { rankedVoices, passages } = await import("../dist/js/viewer-speech.js");
const voices = ["Bells", "Eddy", "Samantha", "Daniel", "Milena"].map((name, i) => ({
  name, lang:["en-US", "en-US", "en-US", "en-GB", "ru-RU"][i], localService:true,
}));
assert.deepEqual(rankedVoices(voices, "en", ["en-GB"]).map(v => v.name), ["Daniel", "Samantha", "Eddy"]);
assert.equal(rankedVoices(voices, "ru")[0].name, "Milena");
assert.equal(rankedVoices(voices, "es").length, 0);
const spoken = passages("The little fox\nran home. Hello!\n\nHere we are.", "en");
assert.deepEqual(spoken.map(p => p.text), ["The little fox ran home.", "Hello!", "Here we are."]);
assert(spoken[1].pause > spoken[0].pause);
const longSentence = "Очень длинная история, ".repeat(20).trim();
const fragments = passages(longSentence, "ru");
assert(fragments.every(p => p.text.length <= 180));
assert.equal(fragments.map(p => p.text).join(" "), longSentence);
assert.equal(cleanOutput("  ¿ Hola &amp; adiós ? <br/> It&#39;s   here ! "), "¿Hola & adiós?\nIt's here!");
assert.equal(forTranslation("Краси-\nвый\nвелосипед!\n\nПуть"), "Красивый велосипед!\n\nПуть");
const line = (text, y0, confidence = 95) => ({text, confidence, bbox:{y0, y1:y0+20}});
assert.equal(readLines([{paragraphs:[{lines:[line("ハッ ケ ヨ イ", 0)]}]}], "ja").text, "ハッケヨイ");
const sample = readLines([{ paragraphs:[{ lines:[
  line("1", 0), line("Вылетает из ворот", 30), line("и уносится вперед.", 55),
  line("*", 100), line("ы", 180, 10), line("Он вперед летит, летит,", 420), line("2", 490),
] }] }]);
assert.equal(sample.text, "Вылетает из ворот и уносится вперед.\n\nОн вперед летит, летит,");
assert.equal(sample.discarded, 4);
const prose = readLines([{paragraphs:[
  {lines:[line("  Краси-", 0), line("вый   велосипед  !", 25)]},
  {lines:[line("А  где", 50), line("он  ?", 75)]},
]}]);
assert.equal(prose.text, "Красивый велосипед!\n\nА где он?");
assert.equal(forTranslation("  One   line \n wraps .  \n \n\n Two\t lines !"), "One line wraps.\n\nTwo lines!");
assert.equal(forTranslation("Name, .\nNext,"), "Name, Next,");
assert.equal(readLines([{paragraphs:[
  { lines:[line("Вперед,", 0)] }, { lines:[line("он летит.", 25), line("Новый абзац.", 63)] },
]}]).text, "Вперед, он летит.\n\nНовый абзац.");
assert.equal(forTranslation("大\n山"), "大山");
const { myMemory } = await import("../dist/js/my-memory.js");
const scan = "https://www.childrenslibrary.org/book/images/page.jpg";
const proxy = imageRequest(scan);
assert.equal(proxy.origin, "https://wsrv.nl");
assert.equal(proxy.searchParams.get("url"), scan);
for (const path of [
  scan + "?token=secret", scan + "#fragment", scan.replace("https:", "http:"),
  scan.replace("www.", "name@www."), scan.replace(".org/", ".org.example/"), scan.replace(".jpg", ".html"),
]) assert.throws(() => imageRequest(path));
assert.equal(await myMemory("hello", "en", "en", assert.fail), "hello");
assert.equal(await myMemory("hello", "en", "es", async (_, url) => {
  assert.equal(url.origin, "https://api.mymemory.translated.net");
  assert.equal(url.searchParams.get("q"), "hello");
  assert.equal(url.searchParams.get("langpair"), "en|es");
  return { responseStatus:200, responseData:{ translatedText:"hola" } };
}), "hola");
await assert.rejects(myMemory("hello", "en", "es", async () => ({ responseStatus:403, responseDetails:"language pair" })), /MyMemory/);
assert.deepEqual(exported, await loadCatalog());
const counts = {};
const urls = new Set();
for (const book of exported.books) {
  counts[book.source_id] = (counts[book.source_id] || 0) + 1;
  assert(!urls.has(book.source_url));
  urls.add(book.source_url);
  if (book.source_id === "bloom") {
    assert.match(book.id, /^bloom-[A-Za-z0-9]{10}$/);
    assert.equal(book.source_url, "https://bloomlibrary.org/book/" + book.id.slice(6));
    assert.equal(book.cover_reference_url, "./assets/bloom/" + book.id.slice(6) + ".webp");
    assert(!book.h5p && !book.details && book.genres.length);
    assert.equal(book.languages.length, 1);
    assert(["en","es"].includes(book.languages[0]));
    assert(!bibleBook({title:book.title, tags:book.genres}));
    assert.equal(book.yearFrom, book.yearTo);
  } else if (book.source_id === "gdl") {
    assert.equal(new URL(book.source_url).origin, "https://digitallibrary.io");
    if (book.cover_reference_url) {
      assert.equal(new URL(book.cover_reference_url).origin, "https://content.digitallibrary.io");
      assert(book.details.license);
      assert.throws(() => imageRequest(book.cover_reference_url));
    } else assert(!book.h5p);
  } else assert.equal(new URL(book.cover_reference_url).origin, new URL(book.source_url).origin);
  if (book.source_id === "togda") {
    assert.equal(book.scan_pages.length, book.pages);
    for (const path of book.scan_pages) {
      const page = new URL(path, book.source_url);
      assert.equal(page.origin, new URL(book.source_url).origin);
      assert.equal(imageRequest(page).searchParams.get("url"), page.href);
    }
  }
  assert.deepEqual(Object.keys(book).sort(), [
    ...(book.cover_reference_url ? ["cover_reference_url"] : []), ...(book.h5p ? ["h5p"] : []), ...(book.details ? ["details"] : []),
    "author", "genres", "id", "languages", "pages", "places", ...(book.source_id === "togda" ? ["scan_pages"] : []), "source_id", "source_url", "title", "yearFrom", "yearTo",
  ].sort());
  for (const place of book.places)
    assert.deepEqual(Object.keys(place).sort(), ["country", "latitude", "longitude", "role"]);
}
assert.deepEqual(counts, { icdl: 3859, togda: 373, gdl: 6025, bloom: 1954 });
const bloom = exported.books.filter(book => book.source_id === "bloom");
assert.equal(exported.sources.bloom, "Bloom Library");
assert.equal(groupPlaces(bloom).size, 24);
assert.deepEqual(yearCounts(bloom, 2014, 2026), [39,48,404,107,32,152,255,115,36,240,142,193,191]);
assert.equal(new Set(bloom.map(b => b.languages[0] + ":" + titleKey(b.title))).size, bloom.length);
const { filterBooks } = await import("../dist/js/filters.js");
const selection = { place:"Peru", language:"es", genre:"Level 4", from:2023, to:2023 };
const filtered = filterBooks(bloom, selection);
assert.equal(filtered.matches.length, 2);
assert.equal(filtered.timeline.length, 4);
assert.equal(groupPlaces(filtered.candidates).get("Peru").workIds.size, 2);
assert.equal(filtered.languages.get("es"), 2);
assert.equal(filtered.genres.get("Talking Books"), 5);
assert(filtered.matches.some(book => book.id === "bloom-06nwrRWgZq"));
assert.equal(filterBooks(bloom, {place:"unknown"}).matches.length, 1267);
assert.equal(filterBooks(bloom, {language:"en"}).matches.length, 1707);
assert.equal(filterBooks(bloom, {language:"es"}).matches.length, 247);
assert.equal(filterBooks(bloom, {language:"en", genre:"List: Book Dash"}).matches.length, 71);
assert.equal(filterBooks(bloom, {place:"Guatemala", language:"es", from:2024, to:2024,
  genre:"Bookshelf: Guatemala-MOE-Books"}).matches.length, 16);
const { bloom: adapter } = await import("../catalog/bloom.mjs");
for (const change of [{id:"../example"}, {year:0}, {countries:["Unmapped"]}, {languages:["fr"]}, {languages:["en","es"]}, {pages:1}]) {
  const row = {id:"06nwrRWgZq", year:2023, countries:[], pages:14, languages:["es"], ...change};
  await assert.rejects(adapter.load(file => file.includes("places") ? [] : {books:[row], languages:{es:"Spanish"}}, new Map()), /Invalid Bloom/);
}
const gdl = exported.books.filter(book => book.source_id === "gdl");
assert.equal(gdl.filter(book => book.h5p).length, 5673);
assert.equal(gdl.filter(book => book.genres.includes("Library Books")).length, 4031);
assert.equal(gdl.filter(book => book.genres.includes("Classroom Books")).length, 1994);
const gdlPins = groupPlaces(gdl);
assert.equal(gdlPins.size, 22);
assert(!gdlPins.has("Norway"));
assert.equal(gdlPins.get("Nepal").workIds.size, 1578);
assert.equal(gdl.filter(b => !b.places.length).length, 266);
assert(gdl.every(b => b.places.length <= 1 && Number.isInteger(b.yearFrom) && b.yearFrom === b.yearTo));
assert.deepEqual(yearCounts(gdl, 2022, 2026), [4899, 1101, 9, 0, 16]);
const gdlBook = id => gdl.find(b => b.id === "gdl-" + id);
for (const [id, role, country] of [
  [1462, "Content provider", "India"], [1584, "Book project", "Cambodia"],
  [5185, "GDL language program", "Cambodia"], [5430, "Edition region", "Nepal"],
]) {
  const [place] = gdlBook(id).places;
  assert.equal(place.role, role);
  assert.equal(place.country, country);
}
assert.equal(gdlBook(45640).yearFrom, 2026);
assert.match(gdlBook(45640).cover_reference_url, /uploads\/2026\//);
assert.equal(gdlBook(45216), undefined); // French translation of Thato's Birthday Surprise.
assert(gdlBook(2216));
assert.deepEqual(exported.books.filter(b => b.title === "Magozwe").map(b => b.languages[0]).sort(), ["en", "es-ni"]);
assert.equal(exported.aliases["gdl-1930"], "bloom-JX1x45tTRz");
const byId = new Map(exported.books.map(book => [book.id, book]));
for (const [id, canonical] of Object.entries(exported.aliases)) {
  assert(!byId.has(id));
  assert(byId.has(canonical));
}
const { selectEditions } = await import("../catalog/editions.mjs");
const editionRow = (id, title, code, work, author = "") => ({
  book:{id, title, languages:[code], source_id:"test", author}, work,
});
const selected = selectEditions([
  editionRow("1", "The Ocean", "en", 1), editionRow("2", "El océano", "es-NI", 1),
  editionRow("3", "Океан", "ru", 1), editionRow("4", "La mer", "fr", 1),
  editionRow("5", "THE OCEAN!", "en-US", 2), editionRow("6", "Other", "de", 2),
  editionRow("7", "Bäume", "de", 3), editionRow("8", "Arbres", "fr", 3),
  editionRow("9", "Загадки", "ru", 4, "Лев Мордвинов"), editionRow("10", "Загадки", "ru", 5, "Софья Федорченко"),
]);
assert.deepEqual(selected.books.map(b => b.id), ["1","2","3","7","8","9","10"]);
assert.equal(selected.aliases["5"], "1");
const linked = JSON.parse(await readFile(new URL("../data/gdl.json", root), "utf8"));
const families = new Map(linked.map(row => [row.id, row.sameWorkAs || row.id]));
const codesByWork = new Map();
for (const book of gdl) {
  const work = families.get(Number(book.id.slice(4)));
  const code = book.languages[0].split("-")[0];
  if (!codesByWork.has(work)) codesByWork.set(work, new Set());
  const codes = codesByWork.get(work);
  assert(!codes.has(code));
  codes.add(code);
}
for (const codes of codesByWork.values()) {
  const chosen = [...codes].filter(code => ["en","es","ru"].includes(code));
  if (chosen.length) assert.equal(chosen.length, codes.size);
}
for (const rows of [exported.books, icdl, russianCollection, gdl, bloom]) {
  const counts = filterBooks(rows, {});
  assert.equal(counts.languages.get(""), rows.length);
  assert.equal(counts.genres.get(""), rows.length);
  for (const [code, count] of counts.languages)
    assert.equal(count, rows.filter(b => !code || b.languages.includes(code)).length);
}
const { displayDate } = await import("../dist/js/source-card.js");
for (const source_id of ["bloom","gdl"])
  assert.equal(String(displayDate({source_id, yearFrom:2021, yearTo:2021})), "2021");
assert.equal(displayDate({source_id:"icdl", yearFrom:1910, yearTo:1912}), "1910–1912");
const { lang, setLanguageNames } = await import("../dist/js/ui.js");
setLanguageNames(exported.languageNames);
assert.deepEqual(exported.languageNames, {en:"English", es:"Spanish"});
for (const code of new Set(bloom.flatMap(book => book.languages))) assert(lang(code));
for (const code of new Set(gdl.flatMap(book => book.languages))) assert(lang(code));
const child = gdl.find(book => book.id === "gdl-1604");
assert.equal(child.title, "Child's Play");
assert.equal(child.source_url, "https://digitallibrary.io/book/childs-play/");
assert.equal(child.h5p, 168);
assert.deepEqual(child.genres, ["Level 4", "Library Books"]);
assert.equal(child.yearFrom, 2022);
assert.deepEqual(child.places, []);
const { gdlFields } = await import("../catalog/gdl.mjs");
const edition = {cover:"2022/03/cover.png", license:"cc-by-4-0", h5p:168};
for (const cover of ["//bad.example/cover.png", "2022/03/x.svg", "2022/03/a.png?x", "../cover.png"])
  assert.throws(() => gdlFields({...edition, cover}, "bad"), /cover/);
assert.throws(() => gdlFields({...edition, license:null}, "bad"), /license/);
assert.throws(() => gdlFields({...edition, h5p:"123"}, "bad"), /content ID/);
assert.deepEqual(gdlFields({}, "missing"), {});
const { loadGdl, parseGdl } = await import("../dist/js/gdl.js");
const fixture = (path = "images/fox.png") => ({
  id:"168", library:{name:"H5P.InteractiveBookSimple"},
  params:JSON.stringify({bookCover:{contributors:[{type:"Author", name:"A &amp; B"}]},
    chapters:[{params:{content:[
      {content:{ library:"H5P.Image 1.1", params:{file:{path}, alt:"Fox"} }},
      {content:{ library:"H5P.AdvancedText 1.1", params:{text:"<p>One &amp; two</p><p>Three<br>Four</p>"} }},
    ]}}]}),
});
const signal = new AbortController().signal;
const story = await loadGdl(168, signal, async (url, options) => {
  assert.equal(url, "https://content.digitallibrary.io/wp-json/content-api/v1/h5p/168");
  assert.equal(options.credentials, "omit");
  assert.equal(options.redirect, "error");
  return Response.json(fixture());
});
assert.equal(story.pages[0].text, "One & two\n\nThree\nFour");
assert.equal(story.pages[0].images[0].src, "https://content.digitallibrary.io/wp-content/uploads/h5p/content/168/images/fox.png");
assert.equal(story.credits[0].name, "A & B");
assert.throws(() => parseGdl(fixture(), 169));
for (const path of ["//evil.org/x.jpg", "images/../x.jpg", "images/a.svg", "images/a.png?q"])
  assert.throws(() => parseGdl(fixture(path), 168));
await assert.rejects(loadGdl(168, signal, async () => new Response("", {status:404})));
await assert.rejects(loadGdl(168, signal, async () => Response.json({})));
await assert.rejects(loadGdl(168, signal, async () => new Response("x".repeat(4194305))), /too large/);
const bicycle = exported.books.find(book => book.id === "togda-2275");
const third = scanPageUrl(bicycle, 3);
assert.equal(scanPageUrl(bicycle, 3, true), third.replace("/1170/", "/555/"));
const reviewed = reviewedReading(third, "ru");
assert.match(reviewed.ru, /Кто\? Куда\?[\s\S]*два блестящих колеса/);
assert.match(reviewed.en, /bicycle[\s\S]*Two gleaming wheels/);
assert.match(reviewed.es, /bicicleta[\s\S]*Dos ruedas relucientes/);
assert.equal(reviewedReading(third, "en"), undefined);
assert.equal(reviewedReading(scanPageUrl(bicycle, 4), "ru"), undefined);
assert.deepEqual(bicycle.details, {illustrator:"Нина Кашина", publisher:"ГОСИЗДАТ", published:"1930"});
assert.equal(exported.books.find(book => book.id === "icdl-pottale_00870012").details.publisher, "Henry Altemus Company");
assert(!exported.books.some(book => book.details && ("Abstract" in book.details || "contributors" in book.details)));
const example = {
  key: "one", title: "Example", url: "https://example.org/one", languages: ["en"],
  places: [], genres: [], cover: "private", description: "private",
};
const source = { id: "example", name: "Library", origin: "https://example.org", load: () => [example] };
await assert.rejects(loadCatalog({ sources: [{ ...source, id: undefined }] }), /library/);
const check = (...rows) => loadCatalog({ sources: [{ ...source, load: () => rows }] });
for (const url of ["http://example.org/one", "https://example.org.evil.test/", "https://user@example.org/", "https://example.org/?secret=1"])
  await assert.rejects(check({ ...example, url }), /source URL/);
await assert.rejects(check(example, example), /duplicate book ID/);
await assert.rejects(check(example, { ...example, key: "two" }), /duplicate source URL/);
await assert.rejects(check({ ...example, places: [{ latitude: 91, longitude: 1 }] }), /coordinates/);
await assert.rejects(check({ ...example, yearFrom: 2020, yearTo: 1900 }), /years/);
const preview = row => loadCatalog({ sources: [{...source, preview:true, load: () => [row]}] });
await assert.rejects(preview({...example, cover:"https://wrong.example/cover.jpg"}), /Invalid cover/);
await assert.rejects(preview({...example, cover:"https://example.org/cover.jpg", pages:1, scanPaths:["//wrong.example/page.jpg"]}), /page paths/);
const defaults = await loadCatalog({ local: true, sources: [source] });
assert(!JSON.stringify(defaults).includes("private"));
assert.equal(defaults.books[0].reader, undefined);
assert.equal(defaults.books[0].pages, null);

const files = new Set(await readdir(root, { recursive: true }));
const vendor = [
  "tesseract.esm.min.js", "worker.min.js", "worker.min.js.LICENSE.txt", "tesseract.min.js.LICENSE.txt",
  "LICENSE.md", "LICENSE", "tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm.js",
].map(name => "ocr/" + name);
for (const file of vendor) assert(files.has(file), file);
const bloomFiles = new Set(["assets/bloom", "bloom"]);
for (const book of bloom) {
  const cover = book.cover_reference_url.slice(2);
  const path = "bloom/" + book.id.slice(6) + ".json";
  bloomFiles.add(cover);
  bloomFiles.add(path);
  const image = await readFile(new URL(cover, root));
  assert.equal(image.toString("ascii", 8, 12), "WEBP");
  const data = await read(path);
  assert.doesNotMatch(data, /bloomharvest\/|BloomLibraryBooks|"(?:baseUrl|ACL|folder)":/);
  const reading = JSON.parse(data);
  assert.equal(reading.pages.length, book.pages);
  assert.equal(reading.language, book.languages[0]);
  assert.match(reading.license, /^(cc0-1|cc-by(-nc)?(-sa)?-[34])-0$/);
  assert(Array.isArray(reading.credits));
  for (const page of reading.pages) {
    assert(page.text || page.images.length);
    for (const image of page.images) assert(!/[\\/%?#:]/.test(decodeURIComponent(image.src)));
  }
}
for (const file of files) {
  if (bloomFiles.has(file)) continue;
  if (file === "ocr" || vendor.includes(file)) continue;
  if (["assets", "js", "assets/relief.jpg", "assets/world.json"].includes(file)) continue;
  assert.match(file, /^(index\.html|catalog\.json|(?:library|globe|viewer)\.css|js\/(?:app|translation|ocr|book|viewer-speech|viewer|gdl|bloom|years|text|zoom|editions|scan-text|my-memory|filters|catalog|catalog-terms|catalog-language|source-card|storage|scan-page|ui|map|book-card|globe|globe-surface)\.js)$/);
  const text = await read(file);
  assert.doesNotMatch(text, /\/api\/|OCR_SPACE_API_KEY|ATLAS_PASSWORD|peter-rabbit|\.env\.online|\.local\/|["']\/(assets|js)\//);
  if (file.endsWith(".js")) {
    for (const [, dependency] of text.matchAll(/from ["']\.\/([^"']+)["']/g))
      assert(files.has("js/" + dependency), dependency);
  }
}
const html = await read("index.html");
assert(!html.includes("scan-reader"));
assert(!html.includes("page-source"));
for (const file of ["index.html","js/viewer.js","js/gdl.js"])
  assert.doesNotMatch(await read(file), /viewer-format|Bloom Player/);
assert(html.includes('id="page-viewer"'));
assert(html.includes('type="reset" form="filters" id="reset-filters"'));
assert(html.includes('id="page-previews"'));
assert(html.includes('class="read-translation"'));
const credits = [...html.matchAll(/<footer\b[^>]*>([\s\S]*?)<\/footer>/g)];
assert.equal(credits.length, 2);
assert(!credits[0][1].includes("mymemory.translated.net"));
assert(credits[1][1].includes('href="https://mymemory.translated.net/"'));
assert.match(credits[0][1], /<details>[\s\S]*?class="source-open"[\s\S]*?<\/details>/);
assert(!html.includes('class="viewer-zoom"'));
assert(!html.includes('id="q"'));
assert(html.includes("Подколлекции"));
assert(!html.includes("processing-note"));
for (const host of new Set(exported.books.filter(book => book.cover_reference_url?.startsWith("https://")).map(book => new URL(book.cover_reference_url).origin)))
  assert(html.includes(host), "Missing image origin " + host);
for (const [, path] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) assert(files.has(path));
for (const path of ["assets/relief.jpg", "assets/world.json", "catalog.json", "globe.css"]) assert(files.has(path));
console.log("Verified public files, library boundaries and source links.", counts);
