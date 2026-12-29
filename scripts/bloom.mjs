// Refresh the English and Spanish atlas editions. Use a fresh ignored cache for each run.
import { mkdir, access, copyFile, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { bloomEdition, supportsAtlas } from "../public/js/bloom.js";
import { parseBloom } from "../server/bloom.mjs";
import { bibleBook, mixedOrMislabeled, readingLanguage, titleKey, uniqueEditions } from "./bloom-selection.mjs";
import { execFileSync } from "node:child_process";
import { bloomPlaces } from "../catalog/bloom.mjs";

const cache = resolve(process.argv[2] || ".cache/bloom");
await mkdir(cache + "/files", { recursive:true });
async function grid() {
  const path = cache + "/grid.json";
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const app = process.env.BLOOM_APP_ID;
  if (!app || !/^[a-zA-Z0-9]+$/.test(app)) throw Error("Supply BLOOM_APP_ID or a cache with grid.json");
  const url = new URL("https://server.bloomlibrary.org/parse/classes/books");
  url.search = new URLSearchParams({
    where: JSON.stringify({inCirculation:true, draft:false, rebrand:false, baseUrl:{$exists:true}}),
    keys:"title,country,langPointers,tags,createdAt,features,pageCount,baseUrl,harvestState,show,license,internetLimits,bookHashFromImages,bookInstanceId,publisher,originalPublisher,originalTitle,brandingProjectName,inCirculation,draft,rebrand", include:"langPointers",
    limit:50000, count:1,
  });
  const raw = execFileSync("curl", ["-fsS", "--compressed", "--max-time", "120", "-H",
    "X-Parse-Application-Id: " + app, url.href], { maxBuffer:64 * 1024 * 1024 });
  const data = JSON.parse(raw);
  await writeFile(path, raw);
  return data;
}

const places = bloomPlaces(JSON.parse(await readFile(new URL("../data/places.json", import.meta.url))));
const clean = text => text.normalize("NFC").trim().replace(/\s+/g, " ");
const aliases = new Map([...places.keys()].map(name => [name.toLowerCase(), [name]]));
for (const [names, countries] of [
  [["England"], ["United Kingdom"]],
  [["Бишкек", "Bishkek"], ["Kyrgyzstan"]],
  [["افغانستان"], ["Afghanistan"]],
  [["భారత్ (India)", "Nagaland"], ["India"]],
  [["Ayiti"], ["Haiti"]],
  [["México"], ["Mexico"]],
  [["Moçambique", "Mocambique"], ["Mozambique"]],
  [["Timor-Leste"], ["East Timor"]],
  [["Viet Nam"], ["Vietnam"]],
  [["Viet Nam and United States"], ["Vietnam", "United States"]],
  [["Canada, Aus, NZ, SA, UK, US"], ["Canada", "Australia", "New Zealand", "United Kingdom", "United States"]],
  [["ประเทศไทย", "ไทย", "ภาคกลาง,ประเทศไทย"], ["Thailand"]],
  [["বাংলাদেশ"], ["Bangladesh"]],
  [["The Democratic Republic of the Congo", "Congo, Democratic Republic of the", "RD Congo", "RDC"], ["Democratic Republic of the Congo"]],
  [["Perú"], ["Peru"]],
  [["नेपाल"], ["Nepal"]],
  [["Lao People's Democratic Republic"], ["Laos"]],
  [["Russian Federation"], ["Russia"]],
  [["Cameroun"], ["Cameroon"]],
  [["Côte d'Ivoire"], ["Ivory Coast"]],
  [["Tanzania", "Tanzania, United Republic of"], ["United Republic of Tanzania"]],
  [["Türkiye"], ["Turkey"]],
  [["Spain, The Americas", "Catalunya"], ["Spain"]],
  [["កម្ពុជា Cambodia"], ["Cambodia"]],
  [["Federated States of Micronesia", "Micronesia (Federated States of)", "FSM"], ["Micronesia"]],
  [["United States of America"], ["United States"]],
  [["Cameroon and Nigeria"], ["Cameroon", "Nigeria"]],
  [["Tchad"], ["Chad"]],
  [["Brasil"], ["Brazil"]],
  [["'Uvea mo Futuna", "Wallis et Futuna"], ["Wallis and Futuna"]],
  [["France, Canada, N.Africa"], ["France", "Canada"]],
  [["Serbia"], ["Republic of Serbia"]],
  [["Portugal, Brazil"], ["Portugal", "Brazil"]],
  [["Suid Afrika"], ["South Africa"]],
  [["PNG"], ["Papua New Guinea"]],
  [["Saudi Arabia, Middle East, N.Africa"], ["Saudi Arabia"]],
  [["Bénin et Togo"], ["Benin", "Togo"]],
  [["Bénin"], ["Benin"]],
  [["NG", "Nigria"], ["Nigeria"]],
  [["République de Guinée"], ["Guinea"]],
  [["Kachin State, Myanmar"], ["Myanmar"]],
  [["India, Nepal", "Nepal, India"], ["India", "Nepal"]],
  [["Guatemla"], ["Guatemala"]],
  [["Türkmenistan"], ["Turkmenistan"]],
  [["中國"], ["China"]],
  [["Buurundi"], ["Burundi"]],
  [["Islamic Republic of Iran"], ["Iran"]],
  [["Spain Colombia"], ["Spain", "Colombia"]],
]) {
  for (const name of names) aliases.set(name.toLowerCase(), countries);
}

function countries(value) {
  const label = clean(value || "").toLowerCase().replace(/\.$/, "").replace(/^(бишкек|bishkek)[ -]*20\d\d$/, "$1");
  return aliases.get(label) || [];
}

const features = {
  talkingBook:"Talking Books", signLanguage:"Sign Language Books", comic:"Comic Books",
  blind:"Books for the Blind", activity:"Activities", quiz:"Quizzes", video:"Video",
};

function subcollections({tags, features: formats}) {
  const values = axis => tags.filter(tag => tag.startsWith(axis + ":")).map(tag => clean(tag.slice(axis.length + 1)));
  const level = values("level")[0] || values("computedLevel")[0];
  if (!/^[1-4]$/.test(level)) throw Error("Unexpected Bloom reading level");
  return [...new Set([
    "Level " + level,
    ...values("topic").filter(t => !/^no ?topic$/i.test(t)).map(t => t[0].toUpperCase() + t.slice(1)),
    ...Object.keys(features).filter(key => formats.includes(key)).map(key => features[key]),
    ...values("list").map(t => "List: " + t),
    ...values("bookshelf").map(t => "Bookshelf: " + t),
  ])];
}

const {results, count} = await grid();
if (!count || results.length !== count || new Set(results.map(r => r.objectId)).size !== count)
  throw Error("Incomplete Bloom grid");
async function cached(url, path, limit) {
  try { return await readFile(path); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        signal:AbortSignal.timeout(20000), redirect:"error", headers:{"User-Agent":"KidsTalesAtlas/1.0 (book and cover verification)"},
      });
      if ([403,404].includes(response.status)) {
        await response.body.cancel();
        return null;
      }
      if (!response.ok) throw Error("Bloom returned " + response.status);
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > limit) return null;
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      await writeFile(path, data);
      return data;
    } catch (error) {
      if (attempt === 2) throw error;
      await wait(1000 * (attempt + 1));
    }
  }
}

const candidates = [];
const skipped = new Map();
const skip = reason => skipped.set(reason, (skipped.get(reason) || 0) + 1);

async function inspect(row) {
  const id = row.objectId;
  if (mixedOrMislabeled.has(id)) return skip("mislabeled edition");
  if (/\btemplate\b/i.test(row.title)) return skip("template");
  const tag = row.show?.epub?.langTag || row.show?.pdf?.langTag;
  if (tag ? !readingLanguage(tag) : !row.langPointers.some(l => readingLanguage(l.isoCode))) return skip("language");
  let meta;
  try { meta = bloomEdition(id, row); }
  catch { return skip("folder"); }
  if (!supportsAtlas(meta)) return skip("reader");
  if (bibleBook(row)) return skip("Bible metadata");
  const path = cache + "/files/" + id;
  const html = await cached(meta.folder + "index.htm", path + ".htm", 5 * 1024 * 1024);
  if (!html) return skip("unavailable");
  const numbered = [];
  let reading;
  try { reading = parseBloom(html.toString("utf8"), "", numbered); }
  catch { return skip("unsupported pages"); }
  const language = readingLanguage(reading.language);
  if (!language) return skip("page language");
  reading.language = language;
  if (!reading.license?.startsWith(meta.license + "-")) return skip("unverified license");
  const title = clean(row.title).replace(/[\p{Cf}]/gu, "");
  const story = numbered.map(page => page.text).join(" ").trim();
  const letters = story.match(/\p{L}/gu) || [];
  if (letters.length < 10 || letters.filter(c => /\p{Script=Latin}/u.test(c)).length < letters.length * 0.9)
    return skip("missing or mismatched story text");
  if (bibleBook(row, story)) return skip("Bible text");
  if (!titleKey(title)) return skip("empty");
  const cover = await cached(meta.folder.replace("bloomdigital%2f", "thumbnails/thumbnail-256.png"), path + ".png", 2000000);
  if (!cover || cover.length < 8 || cover.readUInt32BE(0) !== 0x89504e47) return skip("missing cover");
  const book = {
    id, title, pages:reading.pages.length, year:new Date(row.createdAt).getUTCFullYear(),
    countries:countries(row.country), languages:[language], genres:subcollections(row),
  };
  candidates.push({book, reading, story, imageHash:row.bookHashFromImages, instance:row.bookInstanceId,
    illustrated:reading.pages.filter(page => page.images.length && page.text).length});
}

const jobs = results.values();
await Promise.all(Array.from({length:8}, async () => {
  for (const row of jobs) await inspect(row);
}));
const retained = uniqueEditions(candidates);
if (!retained.length) throw Error("No readable Bloom editions");
const books = retained.map(entry => entry.book);
const snapshot = {languages:{en:"English",es:"Spanish"}, books};
const destination = new URL("../public/assets/bloom/", import.meta.url);
await mkdir(destination, {recursive:true});
for (const {id} of books) {
  const input = cache + "/files/" + id;
  try { await access(input + ".webp"); }
  catch {
    execFileSync("cwebp", ["-quiet", "-q", "85", input + ".png", "-o", input + ".webp"]);
  }
  await copyFile(input + ".webp", new URL(id + ".webp", destination));
}
const pages = retained.map(({book, reading}) => JSON.stringify(book.id) + ":" + JSON.stringify(reading));
await writeFile(new URL("../data/bloom-pages.json", import.meta.url), "{\n" + pages.join(",\n") + "\n}\n");
await writeFile(new URL("../data/bloom.json", import.meta.url), JSON.stringify(snapshot) + "\n");
console.log("Bloom", books.length, "duplicates", candidates.length - books.length, "skipped", Object.fromEntries(skipped));
