import { hosted, authorized } from "./hosted.mjs";
import { bloomHandler } from "./bloom.mjs";
import { loadCatalog } from "../catalog/index.mjs";
import { catalogLabels } from "./catalog-labels.mjs";
import { scanTranslation } from "./scan-translation.mjs";
import { handleAudio } from "./audio.mjs";
import http from "node:http";
import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { openDatabase, root } from "./db.mjs";
import { catalogService } from "./catalog.mjs";
import { importSeed } from "../scripts/import.mjs";

import { online, demo } from "./online.mjs";

const directory = process.env.ATLAS_DB_DIR || (online ? path.join(root, ".local/catalog-online") : undefined);
const shelf = await loadCatalog({ local: true });
const bloom = bloomHandler(shelf.books);
const db = await openDatabase(directory);
await importSeed(db);
const catalog = await catalogService(db);
if (online) {
  const detail = catalog.detail.bind(catalog);
  catalog.detail = async id => {
    const work = id === demo.id ? demo : await detail(id);
    return work && {...work, online:true, browserTranslation:!process.env.ATLAS_TRANSLATION_MODEL};
  };
}
const labels = await catalogLabels(shelf);
const shelfJson = JSON.stringify({ ...shelf, localize: !online });
const publicDir = path.join(root, "public");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};
function json(res, status, data) {
  res.writeHead(status, { "content-type": mime[".json"] });
  res.end(JSON.stringify(data));
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost"),
      name = decodeURIComponent(url.pathname);
    if (name === "/healthz" && req.method === "GET") return json(res, 200, { ok: true });
    if (!authorized(req)) {
      res.setHeader("WWW-Authenticate", 'Basic realm="Kids\' Tales Atlas", charset="UTF-8"');
      return json(res, 401, { error: "Sign in to read" });
    }
    if (hosted) {
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Cache-Control", "private, no-store");
      if (req.method === "POST" && req.headers["sec-fetch-site"] === "cross-site")
        return json(res, 403, { error: "Use the reader" });
    }
    if (name === "/api/scan-translation") {
      const [status, result] = await scanTranslation(db, catalog, req, url);
      res.setHeader("Cache-Control", "no-store");
      return json(res, status, result);
    }
    if (name.startsWith("/api/audio/")) return await handleAudio(req, res, name, url, catalog);
    if (!["GET", "HEAD"].includes(req.method))
      return json(res, 405, { error: "Read-only catalog" });
    if (name.startsWith("/bloom/") && req.method === "GET") return await bloom(res, name.slice(7));
    if (name === "/api/catalog") {
      res.writeHead(200, { "content-type": mime[".json"] });
      return res.end(shelfJson);
    }
    if (name === "/api/catalog-labels") {
      const [status, result] = await labels(url.searchParams);
      return json(res, status, result);
    }
    if (name === "/api/stories")
      return json(res, 200, catalog.search(url.searchParams));
    if (name === "/api/places")
      return json(res, 200, catalog.map(url.searchParams));
    if (name === "/api/sources/icdl") return json(res, 200, catalog.icdl);
    if (name === "/api/eras") return json(res, 200, catalog.eras);
    if (name.startsWith("/api/stories/")) {
      const story = await catalog.detail(name.slice(13));
      return json(res, story ? 200 : 404, story || { error: "Work not found" });
    }
    if (name.startsWith("/api/"))
      return json(res, 404, { error: "Unknown endpoint" });
    const filename = path.resolve(
      publicDir,
      "." + (name === "/" ? "/index.html" : name),
    );
    if (!filename.startsWith(publicDir + path.sep))
      return json(res, 403, { error: "Outside asset directory" });
    if (!(await stat(filename)).isFile())
      return json(res, 404, { error: "Asset not found" });
    res.writeHead(200, {
      "content-type":
        mime[path.extname(filename)] || "application/octet-stream",
      "x-content-type-options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : await readFile(filename));
  } catch (error) {
    if (error.code === "ENOENT")
      return json(res, 404, { error: "Asset not found" });
    console.error(error.message);
    json(res, 500, { error: "Could not complete request" });
  }
});
const host = hosted && process.env.ATLAS_BIND !== "127.0.0.1" ? "0.0.0.0" : "127.0.0.1";
server.listen(Number(process.env.PORT || (online ? 4179 : 4178)), host, () =>
  console.log("Kids' Tales Atlas at http://" + host + ":" + server.address().port),
);
let stopping = false;
function stopServer() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, stopServer);
