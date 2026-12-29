// Additional island label points from Natural Earth 1:50m countries and map units.
export function bloomPlaces(registry) {
  const places = new Map(registry.filter(p => p.name === p.country).map(p => [p.country, p]));
  for (const [country, latitude, longitude] of [
    ["Comoros", -11.727683, 43.318094], ["Dominica", 15.458829, -61.344958],
    ["French Polynesia", -17.628081, -149.46157], ["Guam", 13.354173, 144.703614],
    ["Maldives", 4.174441, 73.507554], ["Marshall Islands", 7.082568, 171.193609],
    ["Mauritius", -20.299506, 57.565848], ["Mayotte", -12.774755, 45.151319],
    ["Micronesia", 6.887553, 158.234019], ["Palau", 7.518252, 134.580157],
    ["Samoa", -13.639139, -172.438241], ["Seychelles", -4.676659, 55.480175],
    ["Tonga", -21.210026, -175.163014], ["Wallis and Futuna", -14.286415, -178.137436],
  ]) places.set(country, { country, latitude, longitude });
  return places;
}

export const bloom = {
  id: "bloom",
  name: "Bloom Library",
  origin: "https://bloomlibrary.org",

  async load(read, languageNames) {
    const places = bloomPlaces(await read("data/places.json"));
    const snapshot = await read("data/bloom.json");
    for (const [code, name] of Object.entries(snapshot.languages)) {
      Intl.getCanonicalLocales(code);
      if (typeof name !== "string" || !name.trim()) throw Error("Invalid Bloom language " + code);
      languageNames.set(code, name);
    }
    return snapshot.books.map(row => {
      if (typeof row.id !== "string" || !/^[a-zA-Z0-9]{10}$/.test(row.id) ||
          !Number.isInteger(row.year) || row.year < 2014 || row.year > 2100 ||
          !Number.isInteger(row.pages) || row.pages < 2 ||
          row.languages.length !== 1 || !["en", "es"].includes(row.languages[0]))
        throw Error("Invalid Bloom edition " + row.id);
      return {
        key:row.id, url:this.origin + "/book/" + row.id, title:row.title,
        languages:row.languages, genres:row.genres, yearFrom:row.year, pages:row.pages,
        places:row.countries.map(country => {
          if (!places.has(country)) throw Error("Invalid Bloom country for " + row.id);
          return { ...places.get(country), role:"Bloom country" };
        }),
      };
    });
  },
};
