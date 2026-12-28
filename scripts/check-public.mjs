import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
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
const { cleanOutput, forTranslation } = await import("../dist/js/text.js");
const { rankedVoices, passages } = await import("../dist/js/speech.js");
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
  assert.equal(new URL(book.cover_reference_url).origin, new URL(book.source_url).origin);
  if (book.source_id === "togda") {
    assert.equal(book.scan_pages.length, book.pages);
    for (const path of book.scan_pages) {
      const page = new URL(path, book.source_url);
      assert.equal(page.origin, new URL(book.source_url).origin);
      assert.equal(imageRequest(page).searchParams.get("url"), page.href);
    }
  }
  assert.deepEqual(Object.keys(book).sort(), [
    "cover_reference_url", ...(book.details ? ["details"] : []),
    "author", "genres", "id", "languages", "pages", "places", ...(book.source_id === "togda" ? ["scan_pages"] : []), "source_id", "source_url", "title", "yearFrom", "yearTo",
  ].sort());
  for (const place of book.places)
    assert.deepEqual(Object.keys(place).sort(), ["country", "latitude", "longitude", "role"]);
}
assert.deepEqual(counts, { icdl: 4469, togda: 382 });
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
for (const file of files) {
  if (file === "ocr" || vendor.includes(file)) continue;
  if (["assets", "js", "assets/relief.jpg", "assets/world.json"].includes(file)) continue;
  assert.match(file, /^(index\.html|catalog\.json|(?:library|globe|viewer)\.css|js\/(?:app|translation|ocr|book|speech|text|zoom|editions|scan-text|my-memory|catalog|catalog-terms|catalog-language|source-card|storage|scan-page|ui|map|book-card|globe|globe-surface)\.js)$/);
  const text = await read(file);
  assert.doesNotMatch(text, /\/api\/|OCR_SPACE_API_KEY|ATLAS_PASSWORD|peter-rabbit|\.env\.online|\.local\/|["']\/(assets|js)\//);
  if (file.endsWith(".js")) {
    for (const [, dependency] of text.matchAll(/from ["']\.\/([^"']+)["']/g))
      assert(files.has("js/" + dependency), dependency);
  }
}
const html = await read("index.html");
assert(!html.includes("scan-reader"));
assert(html.includes('id="page-viewer"'));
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
for (const host of new Set(exported.books.map(book => new URL(book.cover_reference_url).origin)))
  assert(html.includes(host), "Missing image origin " + host);
for (const [, path] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) assert(files.has(path));
for (const path of ["assets/relief.jpg", "assets/world.json", "catalog.json", "globe.css"]) assert(files.has(path));
console.log("Verified public files, library boundaries and source links.", counts);
