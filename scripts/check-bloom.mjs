import assert from "node:assert/strict";
import { bloomMetadata, playerUrl } from "../dist/js/bloom.js";
import { bibleBook, titleKey, uniqueEditions, readingLanguage } from "./bloom-selection.mjs";
import { readBloom, parseBloom } from "../server/bloom.mjs";

const id = "ABCDEFGHIJ";
const base = "https://s3.amazonaws.com/BloomLibraryBooks/";
const meta = {
  objectId:id, inCirculation:true, draft:false, rebrand:false, harvestState:"Done",
  show:{readOnline:{harvester:true}}, license:"cc-by", features:[],
  baseUrl:base + "Example%2f1700000000000%2fSample%2f",
};
const html = `<body data-l1="es">
  <div data-book="copyright">© Author</div>
  <div data-book="licenseUrl">https://creativecommons.org/licenses/by/4.0/</div>
  <div class="bloom-page cover">
    <div class="bloom-editable" lang="es">Title &amp; subtitle</div>
    <div class="bloom-editable" lang="fr">Hidden title</div>
    <div style="background-image:url('cover%20(1).jpg')"></div>
  </div>
  <div class="bloom-page"></div>
  <div class="bloom-page numberedPage">
    <div class="bloom-editable bloom-visibility-code-on"><p>One<br>Two</p><script>alert(1)</script></div>
    <div class="bloom-imageDescription"><div class="bloom-editable" lang="es">Hidden</div></div>
    <img src="a.png" alt="Image" onerror="alert(2)">
  </div></body>`;
const signal = new AbortController().signal;
const folder = "https://s3.amazonaws.com/bloomharvest/Example%2f1700000000000/bloomdigital%2f";
let requests = 0;
const sample = (change = {}, body = html) => readBloom(id, signal, async (url, options) => {
  requests++;
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
  if (url === folder + "index.htm") return new Response(body);
  assert.equal(new URL(url).pathname, "/parse/classes/books/" + id);
  return Response.json({...meta, ...change});
});
const book = await sample();
assert.equal(requests, 2);
assert.equal(book.pages.length, 2);
assert.equal(book.pages[0].text, "Title & subtitle");
assert.equal(book.pages[0].images[0].src, folder + "cover%20(1).jpg");
assert.equal(book.pages[1].text, "One\nTwo");
assert.equal(book.pages[1].sourcePage, 3);
assert.equal(book.pages[1].images[0].alt, "Image");
assert.equal(book.license, "cc-by-4-0");
assert.equal(book.credits[0].name, "© Author");
assert(!/alert|Hidden/.test(JSON.stringify(book)));
for (const change of [
  {objectId:"different"}, {inCirculation:false}, {draft:true}, {harvestState:"New"},
  {internetLimits:{viewContentsInAnyWay:{countryCode:"CA"}}}, {show:{}},
  ...["user","librarian","harvester","exists"].map(key => ({show:{readOnline:{harvester:true,[key]:false}}})),
]) {
  requests = 0;
  assert.equal(await sample(change), null);
  assert.equal(requests, 1);
}
for (const change of [{license:"cc-by-nd"}, {license:"custom"}, {features:["activity"]}]) {
  requests = 0;
  assert.equal(await sample(change), null);
  assert.equal(requests, 1);
}
await assert.rejects(sample({}, "<html></html>"), /No readable pages/);
for (const name of ["https://example.org/x.jpg", "../x.jpg", "%2e%2e%2fx.jpg", "a.png?x", "a.js"])
  assert.throws(() => parseBloom(html.replace("a.png", name), folder), /image/);
for (const baseUrl of [meta.baseUrl.replace("s3.amazonaws.com", "example.org"),
  meta.baseUrl.replace("Example", "%2e%2e"), meta.baseUrl.replace("Example", "x%252f")])
  await assert.rejects(sample({baseUrl}), /Invalid Bloom/);
await assert.rejects(bloomMetadata("../invalid", signal, assert.fail), /Invalid Bloom ID/);
const old = await bloomMetadata(id, signal, async () => Response.json({...meta,
  baseUrl:base + "a%40example.org%2f12345678-abcd-4321-9876-111111111111%2fTitle%2f"}));
const url = new URL(playerUrl(old.folder, 3));
assert.equal(url.origin, "https://bloomlibrary.org");
assert.equal(url.searchParams.get("start-page"), "2");
assert.equal(url.searchParams.get("url"), old.folder + "index.htm");
assert.equal(url.searchParams.get("paused"), "true");
assert.equal(readingLanguage("es-GT"), "es");
assert.equal(readingLanguage("en-MW"), "en");
assert.equal(readingLanguage("fr"), undefined);
for (const title of ["A5 w/ margins-Cat and Dog", "01b - Cat and Dog", "-25- Cat and Dog", "Square-Cat and Dog"])
  assert.equal(titleKey(title), titleKey("Cat and Dog"));
assert(bibleBook({title:"La parábola del sembrador"}));
assert(bibleBook({title:"Reader", tags:["bookshelf:Bible Stories"]}));
assert(bibleBook({title:"The Innkeeper’s Wife"}, "They named him Jesus."));
assert(bibleBook({title:"Un viaje"}, "Moisés habló con el faraón."));
assert(!bibleBook({title:"Moses and the tyre"}, "Moses is playing with his friends."));
const candidate = (id, title, language, story = "") => ({
  book:{id, title, languages:[language], year:2020}, illustrated:1, story,
});
const story = "This is the same story published with another title.";
assert.deepEqual(uniqueEditions([
  candidate("b", "A6-One", "en"), candidate("a", "One", "en", story),
  candidate("c", "One", "es", story), candidate("d", "Different title", "en", story),
  candidate("e", "A5-Different title", "en", "Earlier wording"),
]).map(x => x.book.id), ["a", "c"]);
console.log("Checked Bloom availability, reader pages, credits, image paths and embedded player.");
