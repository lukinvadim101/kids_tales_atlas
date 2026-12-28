import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { loadCatalog } from "../catalog/index.mjs";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
const read = file => readFile(new URL(file, root), "utf8");
const assets = [
  "library.css", "globe.css", "assets/world.json", "assets/relief.jpg",
  "js/catalog.js", "js/catalog-language.js", "js/catalog-terms.js", "js/source-card.js", "js/storage.js",
  "js/globe.js", "js/globe-surface.js", "js/map.js", "js/book-card.js", "js/ui.js", "js/scan-page.js",
];

const catalog = await loadCatalog();
const template = await read("pages/index.html");
const layout = (await read("public/index.html")).match(/<!-- catalog-start -->([\s\S]+?)<!-- catalog-end -->/);
if (!layout || !template.includes("<!-- catalog -->")) throw Error("Missing catalog template markers");
const html = template.replace("<!-- catalog -->", () => layout[1]);

await rm(dist, { recursive: true, force: true });
for (const folder of ["js/", "assets/"]) await mkdir(new URL(folder, dist), { recursive: true });
for (const file of assets) await copyFile(new URL("public/" + file, root), new URL(file, dist));
await copyFile(new URL("pages/app.js", root), new URL("js/app.js", dist));
await copyFile(new URL("pages/viewer.css", root), new URL("viewer.css", dist));
await writeFile(new URL("catalog.json", dist), JSON.stringify(catalog));
await writeFile(new URL("index.html", dist), html);
console.log("Built dist/ with", catalog.books.length, "books from", Object.keys(catalog.sources).length, "libraries.");
