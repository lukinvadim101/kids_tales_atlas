import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const dir = await mkdtemp(join(tmpdir(), "atlas-hosted-"));
const password = randomBytes(24).toString("hex");
const headers = { authorization: "Basic " + Buffer.from("reader:" + password).toString("base64") };
const child = spawn(process.execPath, ["server/index.mjs"], {
  env: { ...process.env, ATLAS_DB_DIR: dir, ATLAS_PASSWORD: password, ATLAS_HOSTED: "1", ATLAS_ONLINE: "1",
    ATLAS_TRANSLATION_MODEL: "", OCR_SPACE_API_KEY: "", PORT: "0", ATLAS_BIND: "127.0.0.1" },
  stdio: ["ignore", "pipe", "inherit"],
});
const exited = once(child, "exit");
const timeout = setTimeout(() => child.kill("SIGKILL"), 60000);
try {
  let base;
  for await (const line of createInterface({ input: child.stdout })) {
    if (line.includes("http://")) { base = line.split(" ").at(-1); break; }
  }
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
  const get = path => fetch(base + path, { headers });
  assert.equal((await fetch(base + "/healthz")).status, 200);
  for (const path of ["/", "/bloom/06nwrRWgZq.json", "/api/catalog", "/assets/online-fox.png", "/api/scan-translation"])
    assert.equal((await fetch(base + path)).status, 401);
  assert.equal((await get("/")).status, 200);
  for (const path of ["/bloom/invalid.json", "/bloom/0000000000.json", "/.env.online", "/.local/catalog", "/server/index.mjs"])
    assert.equal((await get(path)).status, 404);
  const catalog = await (await get("/api/catalog")).json();
  assert.equal(catalog.books.length, 12211);
  const bloom = catalog.books.find(book => book.id === "bloom-06nwrRWgZq");
  assert.equal(bloom.source_url, "https://bloomlibrary.org/book/06nwrRWgZq");
  assert.equal(bloom.reader, undefined);
  assert.equal(bloom.places[0].country, "Peru");
  assert.equal(catalog.languageNames.es, "Spanish");
  assert.equal((await get("/assets/bloom/06nwrRWgZq.webp")).headers.get("content-type"), "image/webp");
  const gdl = catalog.books.find(book => book.id === "gdl-1604");
  assert.equal(gdl.h5p, 168);
  assert.equal(gdl.reader, undefined);
  for (const path of ["/js/viewer.js", "/js/bloom.js", "/js/gdl.js", "/viewer.css"])
    assert.equal((await get(path)).status, 200);
  assert.equal(catalog.localize, false);
  for (const id of ["icdl-semcarn_00330003", "togda-11430"]) {
    const work = await (await get("/api/stories/" + id)).json();
    assert.equal(work.id, id);
    assert.equal(work.online, true);
    assert(work.scan_page_count > 0);
  }
  const url = "/api/scan-translation?work=online-fox&page=1&source=en&target=en&fragments=1&transcribe=1";
  const post = consent => fetch(base + url, { method: "POST", headers: { ...headers,
    "X-Atlas-Reader": "1", "X-Atlas-Online": consent ? "1" : "0" } });
  assert.equal((await post(false)).status, 403);
  if (process.argv.includes("--ocr")) {
    const result = await (await post(true)).json();
    assert.match(result.original, /little fox found a red apple/i);
    assert.deepEqual(await (await get(url)).json(), result);
    console.log("Checked Tesseract and cached transcription on the fox fixture.");
  }
  console.log("Checked hosted sign-in, health, catalog, reader and consent.");
} finally {
  child.kill();
  await exited;
  clearTimeout(timeout);
  await rm(dir, { recursive: true, force: true });
}
