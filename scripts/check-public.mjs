import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { loadCatalog } from "../catalog/index.mjs";

const root = new URL("../dist/", import.meta.url);
const read = name => readFile(new URL(name, root), "utf8");
const exported = JSON.parse(await read("catalog.json"));
const { imageRequest } = await import("../dist/js/ocr.js");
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
    "cover_reference_url",
    "author", "genres", "id", "languages", "pages", "places", ...(book.source_id === "togda" ? ["scan_pages"] : []), "source_id", "source_url", "title", "yearFrom", "yearTo",
  ].sort());
  for (const place of book.places)
    assert.deepEqual(Object.keys(place).sort(), ["country", "latitude", "longitude", "role"]);
}
assert.deepEqual(counts, { icdl: 4469, togda: 382 });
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
  assert.match(file, /^(index\.html|catalog\.json|(?:library|globe|viewer)\.css|js\/(?:app|translation|ocr|scan-text|my-memory|catalog|catalog-terms|catalog-language|source-card|storage|scan-page|ui|map|book-card|globe|globe-surface)\.js)$/);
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
for (const host of new Set(exported.books.map(book => new URL(book.cover_reference_url).origin)))
  assert(html.includes(host), "Missing image origin " + host);
for (const [, path] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) assert(files.has(path));
for (const path of ["assets/relief.jpg", "assets/world.json", "catalog.json", "globe.css"]) assert(files.has(path));
console.log("Verified public files, library boundaries and source links.", counts);
