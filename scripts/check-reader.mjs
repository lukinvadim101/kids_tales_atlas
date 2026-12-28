import assert from "node:assert/strict";
import { normalizeText, paginate, speechChunks } from "../public/js/book-pages.js";
import { GoogleSpeechService } from "../public/js/speech.js";
import { AudioStoryService, narrationRights } from "../public/js/audio-tale.js";

const source = "\uFEFFWe\u00adave\r\n\r\n«Café!»  你好。\fNext page.";
const b = paginate(source, { language: "en" });
assert.equal(normalizeText(source), "Weave\n\n«Café!» 你好。\fNext page.");
assert.equal(b.pages.length, 2);
assert.ok(b.sentences.every(s => b.text.slice(s.start, s.end) === s.text));
assert.equal(b.pages[1].sentences[0].text, "Next page.");
const manual = paginate("A bright evening.", { manualBreaks: [3] });
assert.deepEqual(manual.pages.map(p => p.sentences.map(s => s.text).join("").trim()), ["A bright", "evening."]);
const long = paginate(("A beautiful world ".repeat(340) + ".\n\n").repeat(4), { language: "en" });
assert.ok(long.pages.length > 4 && long.pages.every(p => p.words <= 250));
for (const s of long.sentences) assert.equal(speechChunks(s, 38).map(c => c.text).join(""), s.text);
const segmenter = Intl.Segmenter;
try {
  Intl.Segmenter = undefined;
  const fallback = paginate("Listen. Again.\n\nNext.", {language:"en"});
  assert.equal(fallback.sentences[0].mode, "paragraph");
  assert.equal(fallback.sentences[1].paragraph, 1);
} finally { Intl.Segmenter = segmenter; }

const { GooglePlayer, googleChunks } = await import("../public/js/google-speech.js");
const phrase = "Сказка начинается. ".repeat(45);
assert.equal([...googleChunks(phrase)].join(" "), phrase.trim());
assert.ok([...googleChunks("Я".repeat(450))].every(chunk => chunk.length <= 180));
let current;
const player = new GooglePlayer(() => current = {
  play: async () => {}, pause() {}, removeAttribute() {}, load() {}
});
const speech = new GoogleSpeechService(player);
const events = [], opts = { language: "en", speed: 1.25 };
const story = paginate("Hello world.\fFine day.", opts);
speech.play(story, opts, e => events.push(e));
assert.equal(current.playbackRate, 1.25);
assert.equal(new URL(current.src, "http://localhost").searchParams.get("q"), "Hello world.");
current.onplaying();
assert.equal(events.at(-1).mode, "sentence");
speech.pause(); assert.equal(events.at(-1).state, "paused");
speech.resume(); current.onended(); current.onplaying();
assert.equal(events.at(-1).sentence.page, 1);
current.onended(); assert.equal(events.at(-1).progress, 1);
assert.equal(speech.state, "stopped");
speech.play(story, {...opts,start:1}, e => events.push(e));
assert.equal(new URL(current.src, "http://localhost").searchParams.get("q"), "Fine day.");
const ended = current.onended; speech.stop();
const count = events.length; ended(); assert.equal(events.length, count);

const license = "Public domain in the USA";
const version = { id:"test/en", language:"en",edition_id:"pg-1",license,source_url:"https://example.org/edition",content:story.text };
const work = {id:"test",title:"Test story",author:"Example",source_id:"pg",access_mode:"local", media:[],
  rights:[{edition_id:"pg-1",license,jurisdiction:"US",evidence_url:"https://example.org/rights"}]};
const provider = { synthesize: async () => ({samples:new Int16Array([1,-1]),sampleRate:22050}) };
const audio = new AudioStoryService(provider);
assert.equal(narrationRights({...work,source_id:"icdl"},version),null);
assert.equal(narrationRights({...work,access_mode:"external"},version),null);
assert.equal(narrationRights({...work,rights:[]},version),null);
await assert.rejects(() => audio.render({...work,rights:[]},version,story,{}));
const {audio: wav,metadata} = await audio.render(work,version,story,{speed:1});
const buffer = Buffer.from(await wav.arrayBuffer());
assert.equal(buffer.subarray(0,4).toString(),"RIFF");
assert.equal(buffer.readUInt32LE(4),buffer.length-8);
assert.equal(buffer.subarray(8,12).toString(),"WAVE");
assert.deepEqual(metadata.chunks.map(c=>c.page),[1,2]);
assert.equal(metadata.rightsEvidence,work.rights[0].evidence_url);
assert.ok(buffer.includes(Buffer.from("Test story")));
console.log("Reader checks passed: normalization, pagination, multilingual offsets, navigation cues, speech fallbacks, rights and WAV assembly.");

const {sourceFragments} = await import("../server/scan-fragments.mjs");
const {sampleBook, sampleReading} = await import("../public/js/peter-rabbit.js");
const {scanTranslation} = await import("../server/scan-translation.mjs");
const row = {
  cleaned:true, language:"en", original:"One rabbit.\n\nAnother rabbit!",translations:{ru:"Один кролик. Ещё один кролик!"},
  matches:{"sentences:ru":["Один кролик.","Ещё один кролик!"]},
  layout:{width:200,height:200,words:[
    {text:"One",box:[10,20,28,14]},{text:"rabbit.",box:[40,20,45,14]},
    {text:"Another",box:[10,90,50,14]},{text:"rabbit!",box:[62,90,45,14]}
  ]}
};
assert.deepEqual(sourceFragments(row).map(f=>f.boxes), [[[5,10,37.5,7]],[[5,45,48.5,7]]]);
assert.equal(sourceFragments({...row,original:"A different passage."})[0].boxes, undefined);
const rtlRow={language:"ar",original:"أرنب صغير.",layout:{width:100,height:100,words:[{text:"أرنب",box:[55,30,20,12]},{text:"صغير.",box:[30,30,22,12]}]}};
assert.deepEqual(sourceFragments(rtlRow)[0].boxes,[[30,30,45,12]]);
const db={query:async()=>({rows:[row]})},catalog={detail:async()=>({...sampleBook,id:"test"})};
const url=new URL("http://localhost/api/scan-translation?work=test&page=1&source=en&target=ru&fragments=1");
const [status,aligned]=await scanTranslation(db,catalog,{method:"GET",headers:{}},url);
assert.equal(status,200);
assert.deepEqual(aligned.fragments.map(f=>f.translation),row.matches["sentences:ru"]);
delete row.matches["sentences:ru"];
const [,legacy]=await scanTranslation(db,catalog,{method:"GET",headers:{}},url);
assert.equal(legacy.translation,row.translations.ru);
assert.ok(legacy.fragments.every(f=>f.translation===undefined));
for(const page of [13,...Array.from({length:29},(_,index)=>16+4*index)]){
  const reading=sampleReading(page,"ru");
  assert.ok(reading.fragments.every(f=>f.original && f.translation && (f.rect || f.boxes?.length)),page);
}
console.log("Scan reader checks passed: sentence anchors, RTL, unaligned text, cached translations and every story page of the sample edition.");

const {PGlite} = await import("@electric-sql/pglite");
const {readFile} = await import("node:fs/promises");
const {Readable} = await import("node:stream");
const {literaryPage,editBlock} = await import("../server/literary-page.mjs");
const memoryDb = new PGlite();
try {
  await memoryDb.exec(await readFile(new URL("../db/migrations/009_literary_pages.sql",import.meta.url),"utf8"));
  const first = ["book","en","ru",1], second = ["book","en","ru",2];
  const once = (_,fn) => fn(), post = {method:"POST"}, get = {method:"GET"};
  const original = {title:"The boat",language:"en",original:"Row, boat!\n\nFloat, boat!"};
  let calls = 0;
  const translate = async (_,fields) => {
    calls++;
    if (fields.length) return {b0:"плыви, лодочка!\nкачается лодочка!"};
    return {blocks:[{lastLine:2,type:"verse",translation:"Плыви, лодочка!\nКачается лодочка!",review:false}],
      terms:[],events:"Песня о лодочке",style:"Повтор"};
  };
  const translated = await literaryPage(memoryDb,post,first,original,null,translate,once);
  assert.equal(translated.fragments[0].translation,"Плыви, лодочка!\n\nКачается лодочка!");
  assert.deepEqual(await literaryPage(memoryDb,get,first,original,null,translate,once),translated);
  assert.equal(calls,2);
  await literaryPage(memoryDb,post,second,original,null,translate,once);
  const correction = () => Readable.from([Buffer.from(JSON.stringify({index:0,before:translated.fragments[0].translation,text:"Плыви, кораблик!\n\nКачайся, кораблик!"}))]);
  assert.equal((await editBlock(memoryDb,correction(),first))[0],200);
  assert.equal((await editBlock(memoryDb,correction(),first))[0],409);
  assert.equal((await literaryPage(memoryDb,get,second,original,null,translate,once)).translation,undefined);
  assert.equal((await literaryPage(memoryDb,get,first,original,null,translate,once)).fragments[0].edited,true);
  for (const key of [["another book","en","ru",1],["book","en","es",1]]) {
    assert.equal((await literaryPage(memoryDb,get,key,original,null,translate,once)).translation,undefined);
  }
} finally { await memoryDb.close(); }
console.log("Literary reader checks passed: stanza breaks, cache isolation, downstream refresh and concurrent corrections.");

const { cleanScanText } = await import("../public/js/scan-text.js");
for (const stamp of ["Digitized by Google", "Digitised by\nGoogle", "Оцифровано Google", "Digitalizado por Google."]) {
  assert.equal(cleanScanText("Story.\n\n" + stamp), "Story.");
  assert.equal(cleanScanText("Story. " + stamp), "Story.");
  assert.equal(cleanScanText(stamp), "");
}
assert.equal(cleanScanText("Google was mentioned in the story."), "Google was mentioned in the story.");

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const strings = [...html.matchAll(/(?:>|(?:aria-label|title|placeholder)=")([^<>"\n]*[а-яёА-ЯЁ][^<>"\n]*)(?=<|")/g)]
  .map(match => match[1].trim()).filter(text => text !== "Русский");
assert(strings.length > 50);
for (const code of ["ru", "en", "es"]) {
  globalThis.localStorage = { getItem: () => code };
  const {locale, t, requestError} = await import("../public/js/catalog-language.js?test=" + code);
  delete globalThis.localStorage;
  assert.equal(locale, code);
  for (const key of strings) assert.equal(/[а-яё]/i.test(t(key)), code === "ru", key);
  assert.match(requestError("OCR.space — ошибка HTTP 503"), /OCR.space.*503/);
}
const { catalogLabels } = await import("../server/catalog-labels.mjs");
const labels = await catalogLabels();
const [code, localized] = await labels(new URLSearchParams({lang:"es", id:sampleBook.id}));
assert.equal(code, 200);
assert.match(localized[sampleBook.id].title, /conejo/i);
console.log("Checked interface strings, Spanish catalog labels and scan stamps.");
