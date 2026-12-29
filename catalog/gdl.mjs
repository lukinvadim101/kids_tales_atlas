const uploads = "https://content.digitallibrary.io/wp-content/uploads/";

export const gdl = {
  id: "gdl",
  name: "Global Digital Library",
  origin: "https://digitallibrary.io",

  async load(read) {
    const countries = new Map();
    for (const place of await read("data/places.json")) {
      for (const code of place.alternative_names) {
        if (/^[A-Z]{2}$/.test(code)) countries.set(code, place);
      }
    }
    return (await read("data/gdl.json")).map(row => {
      if (!Number.isSafeInteger(row.id) || row.id < 1 || typeof row.path !== "string" || !/^\/book\/(?:[\w-]|%[\da-f]{2})+\/$/i.test(row.path))
        throw Error("Invalid GDL edition " + row.id);
      if (!Number.isInteger(row.gdlYear) || row.gdlYear < 2000 || row.gdlYear > 2100)
        throw Error("Invalid GDL listing year for " + row.id);
      const place = countries.get(row.country);
      if ((row.country || row.role) && (!place ||
          !["Edition region", "GDL language program", "Book project", "Content provider"].includes(row.role)))
        throw Error("Invalid GDL country association for " + row.id);
      return {
        key: String(row.id), work: row.sameWorkAs || row.id, url: this.origin + row.path, title: row.title,
        languages: row.languages, genres: row.topics, yearFrom: row.gdlYear,
        places: place ? [{ ...place, role: row.role }] : [],
        publisher: row.publisher, license: row.license, cover: row.cover, h5p: row.h5p,
      };
    });
  },
};

// GDL supplies interactive books, never scans or server-side OCR jobs.
export function gdlFields(row, id) {
  if (!row.license && !row.cover && !row.h5p) return {};
  if (typeof row.license !== "string" || !/^cc-by(?:-nc)?(?:-sa)?-[34]-0$/.test(row.license) ||
      typeof row.cover !== "string" ||
      !/^(?:\d{4}\/\d\d|h5p\/content\/[1-9]\d*\/images)\/[\w.-]+\.(?:jpe?g|png)$/i.test(row.cover))
    throw Error("Invalid GDL cover or license for " + id);
  if (row.h5p !== undefined && (!Number.isSafeInteger(row.h5p) || row.h5p < 1))
    throw Error("Invalid GDL content ID for " + id);
  return {
    cover_reference_url: uploads + row.cover,
    details: { license: row.license, ...(typeof row.publisher === "string" && row.publisher && {publisher: row.publisher}) },
    ...(row.h5p && { h5p: row.h5p }),
  };
}
