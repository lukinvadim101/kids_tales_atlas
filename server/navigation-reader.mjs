import { icdlBookUrl } from "../public/js/icdl-url.js";
import { readFile } from "node:fs/promises";

export async function navigationReader() {
  const {books, places} = JSON.parse(await readFile(new URL("../public/assets/catalogue-navigation.json", import.meta.url), "utf8"));
  const records = new Map(books.map(book => ["icdl-" + book.key, book]));
  const manifests = new Map();
  const peter = records.get("icdl-pottale_00870012");
  if (peter) peter.pages = 136;

  async function loadPages(url, key) {
    const response = await fetch(url, {redirect: "error", signal: AbortSignal.timeout(15000)});
    if (!response.ok) throw Error("ICDL page index unavailable");
    const html = await response.text();
    const pattern = new RegExp('src=["\']images/' + key + '-(\\d+)-thumb20-mini\\.jpg["\']', "gi");
    const pages = [...new Set(Array.from(html.matchAll(pattern), match => match[1]))];
    if (!pages.length) throw Error("ICDL page index is empty");
    return pages;
  }

  return async function detail(id) {
    const book = records.get(id);
    if (!book) return null;
    const sourceUrl = icdlBookUrl(book.url);
    const original = new URL("book/index.html", sourceUrl).href;
    let pages;
    if (!book.pages) {
      if (!manifests.has(id)) {
        manifests.set(id, loadPages(original, book.key).catch(error => {
          manifests.delete(id);
          throw error;
        }));
      }
      pages = await manifests.get(id);
    }
    return {
      id, title:book.title, source_id:"icdl", source_identifier:book.key,
      original_url:original, source_url:sourceUrl, source_name:"International Children’s Digital Library",
      scan_page_count:pages?.length || book.pages, scan_pages:pages, languages:book.languages,
      contributors:book.authors.map(name => ({name, roles:["Author"]})),
      facets:{genre:book.genres}, places:book.places.map(([key, role]) => ({...places[key], role})),
      date_basis:"Publication date", source_date:book.yearFrom === book.yearTo ? book.yearFrom : [book.yearFrom, book.yearTo].filter(Boolean).join("–"),
      editions:[{title:book.title, source_url:sourceUrl, publisher:book.publishers.join(", ")}],
      rights:[], related:[], rights_notice:"Personal reading at ICDL."
    };
  };
}
