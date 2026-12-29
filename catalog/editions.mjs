// Work matching happens before publication. Reader IDs, scan locations and
// language tags remain those of the chosen source edition.
const preferred = new Set(["en", "es", "ru"]);
const baseLanguage = code => code.toLowerCase().split("-")[0];

function normalize(value) {
  // Combining marks distinguish words in scripts such as Devanagari.
  return value.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
}

function titleOf(book) {
  let title = book.title;
  if (book.source_id === "bloom") {
    title = title.replace(/^(?:(?:square|portrait|landscape|a[3456](?: w\/ margins)?)\s*[-:]|-?\d+[a-z]?\s*[-.)]|\d[a-z]\s+|story \d+:)\s*/i, "");
  }
  return normalize(title);
}

function authorKey(author) {
  // Some editions list initials, expanded names or secondary illustrators.
  const primary = author.split(",")[0].replace(/\([^)]*\)/g, "").trim();
  return normalize(primary.split(/\s+/).at(-1));
}

// Reviewed retellings and variations in attribution in the ICDL index.
const sharedStories = new Set([
  "Cinderella", "Little Red Riding Hood", "Mrs. Wiggs of the Cabbage Patch",
  "Piroska és a farkas", "Rip Van Winkle", "Robinson Crusoe in Words of One Syllable",
  "Swiss Family Robinson", "The Babes in the Wood", "The Fables of Æsop",
  "The Pied Piper of Hamelin", "The Three Little Pigs", "Three Little Kittens",
].map(normalize));

function quality({book, curated}) {
  // Prefer reviewed scans, then native digital books, then other scans.
  if (curated) return 5;
  if (book.source_id === "bloom") return 4;
  if (book.h5p) return 3;
  if (book.source_id === "icdl" || book.source_id === "togda") return book.pages ? 2 : 1;
  return 0;
}

export function selectEditions(records) {
  const authors = new Map(), historic = new Set();
  for (const {book} of records) {
    const title = titleOf(book);
    if (book.source_id === "icdl" && book.yearFrom && book.yearFrom < 1950) historic.add(title);
    if (!book.author) continue;
    if (!authors.has(title)) authors.set(title, new Set());
    authors.get(title).add(authorKey(book.author));
  }

  const editions = records.map(record => {
    const {book, work} = record;
    const title = titleOf(book);
    const keys = [];
    // An old scan and a contemporary book with the same generic title can
    // be different works. Keep distinct named authors separate as well.
    const archive = book.source_id === "icdl" && historic.has(title) && !sharedStories.has(title);
    const author = authors.get(title)?.size > 1 && !sharedStories.has(title) ? authorKey(book.author || "") : "";
    if (title) keys.push((archive ? "archive:" : "title:") + title + ":" + author);
    if (work) keys.push(book.source_id + ":work:" + work);
    if (book.h5p) keys.push("h5p:" + book.h5p);
    const languages = [...new Set(book.languages.map(baseLanguage))];
    return {book, keys, languages, priority:quality(record), wanted:languages.some(code => preferred.has(code))};
  });

  // A source work may have translated titles. Match the whole family when
  // one of those titles has a preferred edition in another collection.
  const available = new Set(editions.filter(e => e.wanted).flatMap(e => e.keys));
  const translated = new Set();
  for (const {keys} of editions) {
    if (keys.some(key => available.has(key))) for (const key of keys) translated.add(key);
  }
  const taken = new Map(), keep = new Set(), aliases = {};
  editions.sort((a,b) => b.priority - a.priority ||
    (b.book.pages || 0) - (a.book.pages || 0) || (b.book.yearFrom || 0) - (a.book.yearFrom || 0));
  for (const {book, keys, languages, wanted} of editions) {
    if (!wanted && keys.some(key => translated.has(key))) continue;
    // Multilingual scans are indivisible. Retain one when it adds a language.
    const codes = wanted ? languages.filter(code => preferred.has(code)) : languages;
    const matches = codes.map(code => keys.map(key => taken.get(code + ":" + key)).find(Boolean));
    if (matches.length && matches.every(Boolean)) {
      aliases[book.id] = matches[0];
      continue;
    }
    for (const code of codes) for (const key of keys) taken.set(code + ":" + key, book.id);
    keep.add(book.id);
  }
  return {books:records.map(row => row.book).filter(book => keep.has(book.id)), aliases};
}
