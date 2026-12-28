// The pin locates the catalog partner, independently of publication or subject.
const institution = {
  id: "togda-suzdal", name: "Suzdal", country: "Russia", region: "Eastern Europe",
  latitude: 56.42, longitude: 40.45, role: "Catalog institution",
};

export function togdaBook(record) {
  const years = record.date?.match(/\b\d{4}\b/g)?.map(Number) || [];
  const key = new URL(record.url).pathname.match(/^\/article\/(\d+)$/)?.[1];
  return {
    key, url: record.url, cover: record.cover,
    details: { illustrator: record.artist, publisher: record.publisher, published: record.date },
    title: record.label.match(/^(«.*»)(?:[.\s]|$)/u)?.[1] || record.label,
    author: record.author || "", languages: ["ru"], genres: ["Children’s books"],
    yearFrom: years[0], yearTo: years.at(-1), pages: record.pages.length, scanPaths: record.pages, places: [institution],
  };
}

export const togda = {
  id: "togda",
  name: "Тогда × МИРА",
  reader: true,
  preview: true,
  origin: "https://www.togdazine.ru",
  async load(read) {
    return (await read("data/togda.json")).map(togdaBook);
  },
};
