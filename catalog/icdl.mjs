import { icdlBookUrl } from "../public/js/icdl-url.js";

export const icdl = {
  id: "icdl",
  name: "ICDL",
  reader: true,
  preview: true,
  origin: "https://www.childrenslibrary.org",

  async load(read) {
    const { books, places } = await read("public/assets/catalogue-navigation.json");
    const details = await read("data/icdl-details.json");
    const curated = new Map((await read("data/icdl.json")).map(row => [row.key, row]));
    return books.map(book => {
      const extra = curated.get(book.key);
      const card = details[book.key] || {};
      const credit = role => card.contributors?.filter(c => c.roles.includes(role)).map(c => c.name).join(", ");
      const url = icdlBookUrl(book.url);
      if (!new URL(url).pathname.endsWith("/" + book.key + "/index.html"))
        throw Error("ICDL edition mismatch for " + book.key);
      return {
        key: book.key, title: book.title, author: book.authors.join(", "), url,
        languages: book.languages,
        details: {
          illustrator: credit("Illustrator"), translator: credit("Translator"), publisher: card.Publisher,
          published: card.Published, country: card["Published in"], contributor: card["Contributed by"], isbn: card.ISBN,
        },
        genres: [...new Set([...book.genres, ...(extra?.facets.genre || []).map(g => g.value)])],
        yearFrom: book.yearFrom, yearTo: book.yearTo,
        pages: book.key === "pottale_00870012" ? 136 : book.pages ?? extra?.pageCount,
        places: book.places.map(([key, role]) => ({ ...places[key], role })),
        cover: extra?.coverReference || new URL("book/images/" + book.key + "-0001-thumb20-mini.jpg", url).href,
      };
    });
  },
};
