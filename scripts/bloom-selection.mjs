// Use the language of the source pages, not a translation listed in the grid.
export function readingLanguage(tag) {
  return tag?.match(/^(en|es)(?:-|$)/)?.[1];
}

function fold(value) {
  return value.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}]/gu, "");
}

// Reviewed editions whose text includes a second language in the primary
// field or whose declared language is incorrect, even in the digital HTML.
export const mixedOrMislabeled = new Set([
  "2llZxr1gB5", "BnCsUlJsum", "CQ3g3fuCFB", "EydXzXD2ai", "Hza9CLjQzB", "IwQhF2dXtU",
  "MxGRIYYLUE", "OtWMODs1Ek", "S0cHLAJRQF", "TrsDPEflvP", "VaVvVAqiYF", "WRtjhU7Phz",
  "e8CwUFFPH2", "grS3mPPrz6", "hYiQqs2f3E", "ktZ8zoW8JH", "n4dyfj72c0", "rKVJuqeCB6",
  "tYQ9msf3k5", "tiv67jRPyg", "zdj9WGMoyk", "4K9GPw4zyc", "Rpb1aefCAd", "aUFJNmi073",
  "fpNWIHgadn", "i4ABTAe5HB", "ifmDVWa4k9", "wRkOGAOMu8", "HIf0xwaSvl",
]);

// Retellings identified by comparing repeated covers and overlapping story
// passages. These pairs change names and wording as well as the catalog title.
const sameStory = new Map();
for (const group of [
  ["5J9mFjqYgU","chXkktC40c"], ["DF8oPxLcNF","hQnpn72h6d"], ["IYw5NM10FF","TtDTNiFHDZ","zrk0LdKPJ7"],
  ["IrMVJFDeaF","XN5xO7GNHS"], ["Jrmx74CZAr","TeQOEOxh1W"], ["OTf1DeL0VB","VI4Pzj2ea5"],
  ["SKSrIRF6r8","lzBRvu5mCb"], ["Vhslh1sP43","Y97gQFMHpN"], ["Y2QFOxHOfJ","baRzAazpor"],
  ["hU2A1vftYE","saxmmWDVVs"], ["cHx5T3fBYH","6umwhq0WvV"], ["7XRKU4XUJP","761LoeoB5F"],
  ["HzzFjhPLxn","2u6RD6tjuc"], ["IA5aUNYv5h","HxtDoEU3mn"], ["aPB9BL3rq4","0TZK4PH7ug"],
  ["aeo3n5ry6J","FsWn4VeTx8"], ["h9Fj0GEekJ","YuoJyEV2XM"], ["iB8hlHkYfU","ZDGql37k6i"],
  ["l4wFLYfSit","IiEy37xsJg"], ["mwpwXtdoXw","PH2LexcMWK"], ["s6s7yZE1zC","DebbCmK8ZW"],
  ["tiXLpcyLGn","CxTS2B7OM0"], ["zdyI5TfDQH","WVjGrmqimj"],
]) for (const id of group) sameStory.set(id, group[0]);

const aliases = new Map([
  ["ilistentomybody", "listentomybody"],
  ["tortoisefindshishouse", "tortoisefindshishome"],
]);

const layout = /^(?:a[3456](?: w\/ margins)?|square|landscape|portrait)\s*[-:]\s*|^-?\s*\d+[a-z]?\s*[-.:)]\s*|^\d[a-z]\s+/;

export function titleKey(title) {
  const key = fold(title)
    .trim().replace(layout, "").replace(/^story \d+:\s*/, "").replace(/^the /, "")
    .replace(/\s*[(\[]?(?:print|digital|portrait|landscape|english|spanish|espanol)(?: edition)?[)\]]?$/i, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
  return aliases.get(key) || key;
}

// Some retellings have only a reading-level tag. Check the title, project,
// source title and actual story too, including accent and punctuation variants.
export function bibleBook(row, story = "") {
  const metadata = fold([row.title, row.originalTitle, row.publisher, row.originalPublisher,
    row.brandingProjectName, ...(row.tags || [])].join(" "));
  const content = metadata + " " + fold(story);
  return /bible|biblia|biblic|scripture|spiritual|testament|gospel|evangelio|jesus|jesucristo|christmas story|nativity|natividad/.test(metadata)
    || /\b(?:bible|biblia|biblico|biblica|jesus|jesucristo|christ|cristo|apostles?|apostoles|gospels? of|evangelio|psalms?|salmos?|genesis|exodus|exodo|goliath|goliat|israelites?|israelitas?|pharisees?|fariseos|bethlehem|belen|lazarus|lazaro|galilee|galilea|nazareth|nazaret|el senor dios|holy spirit|espiritu santo|adam and eve|adan y eva|king david|rey david|king solomon|rey salomon|good samaritan|buen samaritano|prodigal son|hijo prodigo|parabola del|parabola de las|god (?:made|created|looked down)|declares the lord|dios (?:creo|(?:los )?hizo)|glory of god|noah.s ark|arca de noe|tower of babel|torre de babel)\b/.test(content)
    || /\b(?:moses|moises|abraham|noah|noe|samson|sanson|jonah|jonas|adan|eve|jacob|david|esther|miriam|mary)\b/.test(content)
      && /\b(?:god|dios|ark|arca|pharaoh|faraon|the lord|israel|angel|eden)\b/.test(content)
    || /\b(?:matthew|mark|luke|john|romans|colossians|ephesians|proverbs|corinthians|galatians|mateo|marcos|lucas|juan|romanos|proverbios|corintios|galatas)\s+\d+:\d+/.test(content);
}

export function uniqueEditions(candidates) {
  // Prefer complete illustrated editions, then the newest listing. An image
  // match alone on one or two pictures can just be a shared publisher logo.
  const variant = entry => Number(layout.test(fold(entry.book.title)));
  candidates.sort((a,b) => variant(a) - variant(b) || b.illustrated - a.illustrated || b.book.year - a.book.year ||
    a.book.id.localeCompare(b.book.id, "en"));
  // Join all matches before choosing a winner. If a renamed translation
  // has two print layouts, excluding only the first would let the second in.
  const groups = new Map();
  const owners = new Map();
  for (const [rank, entry] of candidates.entries()) {
    const {book, imageHash, instance, story} = entry;
    const keys = ["title:" + titleKey(book.title)];
    if (sameStory.has(book.id)) keys.push("work:" + sameStory.get(book.id));
    if (instance) keys.push("instance:" + instance);
    if (imageHash && !/-0+$/.test(imageHash) && parseInt(imageHash, 10) >= 4) keys.push("images:" + imageHash);
    const body = fold(story).replace(/[^\p{L}\p{N}]/gu, "");
    if (body.length >= 30) keys.push("text:" + body);
    const ids = keys.map(key => book.languages[0] + ":" + key);
    const matches = new Set(ids.map(key => owners.get(key)).filter(Boolean));
    let first = candidates.length;
    for (const group of matches) first = Math.min(first, group.rank);
    const group = {rank:Math.min(first, rank), ids:new Set(ids)};
    for (const match of matches) {
      for (const key of match.ids) group.ids.add(key);
      groups.delete(match.rank);
    }
    groups.set(group.rank, group);
    for (const key of group.ids) owners.set(key, group);
  }
  return [...groups.keys()].map(rank => candidates[rank]).sort((a,b) => a.book.id < b.book.id ? -1 : 1);
}
