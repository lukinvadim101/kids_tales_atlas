import { readFile } from "node:fs/promises";
import { selectEditions } from "./editions.mjs";
import { icdl } from "./icdl.mjs";
import { togda } from "./togda.mjs";
import { gdl, gdlFields } from "./gdl.mjs";
import { bloom } from "./bloom.mjs";

export const libraries = [icdl, togda, gdl, bloom];

async function readSnapshot(path) {
  return JSON.parse(await readFile(new URL("../" + path, import.meta.url), "utf8"));
}

function requireText(value, id) {
  if (typeof value !== "string" || !value.trim()) throw Error("Invalid text for " + id);
  return value.trim();
}

function location({ country, latitude, longitude, role }, id) {
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180)
    throw Error("Invalid coordinates for " + id);
  return { country: requireText(country, id), latitude, longitude, role: requireText(role, id) };
}

// Only opted-in libraries may supply externally hosted images to Pages.
function previewFields(source, row, id) {
  const cover = new URL(row.cover);
  if (cover.protocol !== "https:" || cover.origin !== source.origin || cover.username || cover.password ||
      cover.search || cover.hash || !/\.jpe?g$/i.test(cover.pathname)) throw Error("Invalid cover for " + id);
  const fields = { cover_reference_url: cover.href };
  const details = {};
  for (const field of ["illustrator", "translator", "publisher", "published", "country", "contributor", "isbn"]) {
    const value = row.details?.[field];
    if (typeof value === "string" && value.trim()) details[field] = value.trim();
  }
  if (Object.keys(details).length) fields.details = details;
  if (row.scanPaths) {
    if (!Array.isArray(row.scanPaths) || row.scanPaths.length !== row.pages ||
        row.scanPaths.some(path => typeof path !== "string" || !/^\/(images\/gallery|upload\/images)\/[a-z0-9/_-]+\.jpe?g$/i.test(path)))
      throw Error("Invalid page paths for " + id);
    fields.scan_pages = row.scanPaths;
  }
  return fields;
}

// Explicitly project every public field, including nested values. Raw records stay local.
export async function loadCatalog({ sources = libraries, local = false } = {}) {
  const languageNames = new Map();
  const ids = new Set(), urls = new Set(), names = new Map(), records = [];
  for (const source of sources) {
    if (typeof source.id !== "string" || !/^[a-z][a-z0-9]*$/.test(source.id) || names.has(source.id))
      throw Error("Invalid or duplicate library " + source.id);
    names.set(source.id, requireText(source.name, source.id));
    for (const row of await source.load(readSnapshot, languageNames)) {
      const id = source.id + "-" + row.key;
      if (typeof row.key !== "string" || !/^[\w-]+$/.test(row.key) || ids.has(id))
        throw Error("Invalid or duplicate book ID " + id);
      const url = new URL(row.url);
      if (url.protocol !== "https:" || url.origin !== source.origin || url.username || url.password ||
          url.hash || url.search || urls.has(url.href)) throw Error("Unexpected or duplicate source URL for " + id);
      ids.add(id);
      urls.add(url.href);
      const { yearFrom = null, yearTo = yearFrom, pages = null } = row;
      if ((yearFrom !== null || yearTo !== null) &&
          (!Number.isInteger(yearFrom) || !Number.isInteger(yearTo) || yearFrom > yearTo))
        throw Error("Invalid years for " + id);
      if (pages !== null && (!Number.isInteger(pages) || pages < 1)) throw Error("Invalid pages for " + id);
      const languages = row.languages.map(code => requireText(code, id));
      Intl.getCanonicalLocales(languages);
      const book = {
        id, source_id: source.id, source_url: url.href,
        title: requireText(row.title, id), author: row.author ? requireText(row.author, id) : "",
        languages, genres: row.genres.map(genre => requireText(genre, id)),
        places: row.places.map(place => location(place, id)),
        yearFrom, yearTo, pages,
        ...(source === gdl && gdlFields(row, id)),
        ...(source === bloom && { cover_reference_url:"./assets/bloom/" + row.key + ".webp" }),
        ...(!local && source.preview === true && previewFields(source, row, id)),
        ...(local && source.reader === true && { reader: true, cover_reference_url: row.cover }),
      };
      records.push({ book, work:row.work, curated:row.curated });
    }
  }
  if (!records.length) throw Error("Empty catalog");
  return { sources: Object.fromEntries(names), languageNames: Object.fromEntries(languageNames), ...selectEditions(records) };
}
