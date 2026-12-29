// Count each facet against the other filters. A selected value can always be
// changed directly, even after narrowing the results to a single edition.
export function filterBooks(entries, { genre, language, place, from, to }) {
  const candidates = [], matches = [], timeline = [];
  const genres = new Map(), languages = new Map();
  const add = (counts, values) => {
    counts.set("", (counts.get("") || 0) + 1);
    for (const key of new Set(values)) counts.set(key, (counts.get(key) || 0) + 1);
  };
  for (const book of entries) {
    const inPeriod = from == null || (book.yearFrom != null && book.yearFrom <= to &&
      (book.yearTo ?? book.yearFrom) >= from);
    const inCountry = !place || (place === "unknown" ? !book.places.length :
      book.places.some(p => p.country === place));
    const inGenre = !genre || book.genres.includes(genre);
    const inLanguage = !language || book.languages.includes(language);
    if (inPeriod && inCountry) {
      if (inLanguage) add(genres, book.genres);
      if (inGenre) add(languages, book.languages);
    }
    if (!inGenre || !inLanguage) continue;
    if (inCountry) timeline.push(book);
    if (!inPeriod) continue;
    candidates.push(book);
    if (inCountry) matches.push(book);
  }
  return { candidates, matches, timeline, genres, languages };
}
