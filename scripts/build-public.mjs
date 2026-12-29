import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { loadCatalog } from "../catalog/index.mjs";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
const read = file => readFile(new URL(file, root), "utf8");
const assets = [
  "viewer.css", "js/viewer.js", "js/gdl.js", "js/bloom.js", "js/translation.js", "js/book.js", "js/viewer-speech.js", "js/text.js", "js/editions.js", "js/zoom.js",
  "library.css", "globe.css", "assets/world.json", "assets/relief.jpg",
  "js/scan-text.js", "js/my-memory.js", "js/catalog.js", "js/filters.js", "js/years.js", "js/catalog-language.js", "js/catalog-terms.js", "js/source-card.js", "js/storage.js",
  "js/globe.js", "js/globe-surface.js", "js/map.js", "js/book-card.js", "js/ui.js", "js/scan-page.js",
];

const catalog = await loadCatalog();
const template = await read("pages/index.html");
const shared = await read("public/index.html");
const viewer = shared.match(/<dialog id="page-viewer"[\s\S]+?<\/dialog>/);
const layout = shared.match(/<!-- catalog-start -->([\s\S]+?)<!-- catalog-end -->/);
if (!viewer || !template.includes("<!-- viewer -->") || !layout || !template.includes("<!-- catalog -->")) throw Error("Missing catalog template markers");
const html = template.replace("<!-- catalog -->", () => layout[1]).replace("<!-- viewer -->", () => viewer[0]);

await rm(dist, { recursive: true, force: true });
for (const folder of ["js/", "assets/", "ocr/"]) await mkdir(new URL(folder, dist), { recursive: true });
for (const file of assets) await copyFile(new URL("public/" + file, root), new URL(file, dist));
for (const file of ["app.js", "ocr.js"])
  await copyFile(new URL("pages/" + file, root), new URL("js/" + file, dist));

// Tesseract chooses one LSTM core for the browser's WebAssembly capabilities.
const vendor = [
  "tesseract.js/dist/tesseract.esm.min.js", "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/worker.min.js.LICENSE.txt", "tesseract.js/dist/tesseract.min.js.LICENSE.txt",
  "tesseract.js/LICENSE.md", "tesseract.js-core/LICENSE",
  ...["", "-simd", "-relaxedsimd"].map(suffix => "tesseract.js-core/tesseract-core" + suffix + "-lstm.wasm.js"),
];
for (const file of vendor)
  await copyFile(new URL("node_modules/" + file, root), new URL("ocr/" + file.split("/").at(-1), dist));
// Emit only the verified Bloom editions in the current catalog, one request per opened book.
const readings = JSON.parse(await read("data/bloom-pages.json"));
for (const folder of ["assets/bloom/", "bloom/"]) await mkdir(new URL(folder, dist));
for (const book of catalog.books) {
  if (book.source_id !== "bloom") continue;
  const id = book.id.slice(6), reading = readings[id];
  if (reading?.pages.length !== book.pages || reading.language !== book.languages[0])
    throw Error("Bloom reading mismatch for " + id);
  await copyFile(new URL("public/" + book.cover_reference_url, root), new URL(book.cover_reference_url, dist));
  await writeFile(new URL("bloom/" + id + ".json", dist), JSON.stringify(reading));
}
await writeFile(new URL("catalog.json", dist), JSON.stringify(catalog));
await writeFile(new URL("index.html", dist), html);
console.log("Built dist/ with", catalog.books.length, "books from", Object.keys(catalog.sources).length, "libraries.");
