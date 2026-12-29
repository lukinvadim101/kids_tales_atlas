import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { openDatabase } from "../server/db.mjs";
import { chunks, demo, online, translate } from "../server/online.mjs";
import { scanTranslation } from "../server/scan-translation.mjs";

import { sourceLanguages, targetLanguages } from "../public/js/scan-page.js";

assert(online);
delete process.env.ATLAS_TRANSLATION_MODEL;
const catalogBooks = JSON.parse(await readFile(new URL("../public/assets/catalogue-navigation.json", import.meta.url))).books;
for (const language of new Set(catalogBooks.flatMap(book => book.languages)))
  assert(sourceLanguages.includes(language), "Missing OCR pack for " + language);
const live = process.argv.includes("--live");
const original = "The little fox found a red apple.\nHe shared it with his sister.";
const sentence = "лиса ".repeat(150) + "🦊".repeat(200);
assert(chunks(sentence).every(c => Buffer.byteLength(c) <= 500));
assert.equal(chunks(sentence).join("").replaceAll(" ",""), sentence.replaceAll(" ",""));
const dir = await mkdtemp(path.join(tmpdir(),"atlas-online-"));
const db = await openDatabase(dir);
const network = globalThis.fetch;
const calls = [];
const catalog = {detail:async id => id === demo.id ? demo : null};
const url = new URL("http://localhost/api/scan-translation?work=online-fox&page=1&source=auto&target=ru&literary=1&fragments=1");
const run = (method, consent=true) => scanTranslation(db,catalog,{
  method, headers:{"x-atlas-reader":"1","x-atlas-online":consent ? "1" : "0"}
},url);
try {
  globalThis.fetch = async (input,options) => {
    const u = new URL(input);
    calls.push(u.host);
    if (u.href === "https://api.ocr.space/Parse/Image") {
      const configured = process.env.OCR_SPACE_API_KEY;
      assert.ok(options.headers.apikey === (configured || "helloworld"), "Unexpected OCR credential");
      if (live) console.log(configured && configured !== "helloworld" ? "Personal OCR key" : "Demo OCR key");
      assert.equal(options.body.get("language"),"eng");
      if (!live) return Response.json({OCRExitCode:1,ParsedResults:[{
        FileParseExitCode:1, ParsedText:"[Note: the 'helloworld' demo key is for testing only]\n\n" + original + "\nDigitized by Google\n12", TextOverlay:{Lines:[{Words:[
          {WordText:"The",Left:1,Top:2,Width:10,Height:10}
        ]},{Words:[{WordText:"12",Left:410,Top:204,Width:14,Height:12}]}]}
      }]});
    } else {
      assert.equal(u.origin,"https://api.mymemory.translated.net");
      assert.equal(u.searchParams.get("langpair"),"en|ru");
      if (live) console.log("OCR result",u.searchParams.get("q"));
      assert.equal(u.searchParams.get("q"),original.replace("\n"," "));
      if (!live) return Response.json({responseStatus:200,responseData:{translatedText:
        "Лисёнок нашёл красное яблоко. Он поделился им с сестрой."}});
    }
    return network(input,options).catch(error => { console.error(error.cause?.code); throw error; });
  };
  assert.deepEqual(await run("GET"),[200,{}]);
  assert.equal((await run("POST",false))[0],403);
  assert.equal(calls.length,0);
  const [status,data] = await run("POST");
  assert.equal(status,200,data.error);
  assert.equal(data.original,original);
  assert.match(data.translation,/яблок/i);
  assert.match(data.translation,/сестр/i);
  assert.equal(data.fragments.length,1);
  if (live) assert(data.fragments.every(f => f.boxes?.length));
  assert.equal(calls.length,2);
  for (const method of ["GET","POST"]) assert.deepEqual(await run(method),[200,data]);
  assert.equal(calls.length,2);
  const device = new URL(url);
  device.searchParams.set("target","es");
  device.searchParams.set("browser","1");
  const submit = (translations, consent = true) => scanTranslation(db,catalog,
    Object.assign(Readable.from([JSON.stringify({original,translations})]), {
      method:"POST", headers:{"x-atlas-reader":"1","x-atlas-online":consent ? "1" : "0"}
    }),device);
  assert.equal((await submit(["Hola"],false))[0],403);
  assert.equal((await submit([]))[0],409);
  const [code, stored] = await submit(["El zorrito encontró una manzana."]);
  assert.equal(code,200);
  assert.equal(stored.translation,"El zorrito encontró una manzana.");
  assert.deepEqual(stored.fragments[0].boxes, data.fragments[0].boxes);
  assert.deepEqual(await submit(["No sobrescribir"]), [200,stored]);
  assert.equal(calls.length,2);
  console.log(live ? "Live" : "Mock",calls,data.original,data.translation);
  globalThis.fetch = async () => Response.json({responseStatus:429,quotaFinished:true});
  await assert.rejects(translate("fox","en","es"),/лимит/);
  globalThis.fetch = async () => Response.json({responseStatus:200,responseData:{}});
  await assert.rejects(translate("fox","en","es"),/не вернул/);
  const hindi = "यह एक किताब है।";
  const translations = {ru:"Это книга.", en:"This is a book.", es:"Esto es un libro."};
  globalThis.fetch = async (input, options) => {
    const u = new URL(input);
    if (u.hostname === "127.0.0.1") {
      const body = JSON.parse(options.body);
      assert.equal(body.model, process.env.ATLAS_TRANSLATION_MODEL || "qwen3.5:4b");
      return Response.json({message:{content:JSON.stringify({translation:"model response"})}});
    }
    assert.equal(u.hostname, "api.mymemory.translated.net");
    const [from, to] = u.searchParams.get("langpair").split("|");
    if (from === "hi") assert.equal(u.searchParams.get("q"), hindi);
    if (from === "qu") return Response.json({responseStatus:403,responseDetails:"Invalid language pair"});
    return Response.json({responseStatus:200,responseData:{translatedText:translations[to]}});
  };
  for (const source of sourceLanguages) for (const target of targetLanguages) {
    const phrase = source === "hi" ? hindi : "test";
    const expected = source === target ? phrase : ["prs","rar","ms-Arab","qu"].includes(source) ? "model response" : translations[target];
    assert.equal(await translate(phrase,source,target), expected);
  }
  process.env.ATLAS_TRANSLATION_MODEL = "deepseek-r1:7b";
  assert.equal(await translate(hindi,"hi","ru"), "model response");
  console.log("Checked catalog coverage and mocked translation routing for", sourceLanguages.length, "sources and", targetLanguages.length, "targets.");
} finally {
  globalThis.fetch = network;
  await db.close();
  await rm(dir,{recursive:true,force:true});
}
