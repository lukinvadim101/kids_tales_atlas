import { readData } from "./db.mjs";
import { togda, togdaBook } from "../catalog/togda.mjs";

export async function togdaCatalog() {
  const rows = [], pages = new Map();
  for (const record of await readData("togda")) {
    const book = togdaBook(record);
    const id = togda.id + "-" + book.key;
    const contributors = [];
    if (record.author) contributors.push({name: record.author, roles: ["Author"]});
    if (record.artist) contributors.push({name: record.artist, roles: ["Illustrator"]});
    rows.push({
      id, source_id: togda.id, source_identifier: book.key, source_name: togda.name,
      title: book.title, label: record.label, author: book.author, contributors,
      source_url: book.url, original_url: book.url, cover_reference_url: book.cover,
      source_date: record.date, yearFrom: book.yearFrom ?? null, yearTo: book.yearTo ?? null,
      era: String(book.yearFrom ?? "Undated"), date_basis: "Publication date",
      publishers: record.publisher ? [record.publisher] : [], places: book.places,
      genre: book.genres[0], facets: {genre: book.genres}, languages: book.languages,
      media_types: ["scan"], access_mode: "external", scan_page_count: book.pages
    });
    pages.set(id, record.pages);
  }
  return {rows, pages};
}
