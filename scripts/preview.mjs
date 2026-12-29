import { bloomHandler } from "../server/bloom.mjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const bloom = bloomHandler(JSON.parse(await readFile(new URL("../dist/catalog.json", import.meta.url))).books);
const base = "/kids_tales_atlas/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".jpg": "image/jpeg", ".webp": "image/webp" };

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/") return res.writeHead(302, { location: base }).end();
  const file = pathname.slice(base.length) || "index.html";
  if (!pathname.startsWith(base) || !/^([\w-]+\/)*[\w-]+(?:\.[\w-]+)*$/.test(file))
    return res.writeHead(404).end();
  try {
    if (file.startsWith("bloom/") && req.method === "GET") return await bloom(res, file.slice(6));
    let data = await readFile(new URL("../dist/" + file, import.meta.url));
    if (file === "index.html") data = data.toString().replace("<html ", "<html data-bloom-pages ");
    res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(Number(process.env.PORT || 4180), "127.0.0.1", function () {
  console.log("Preview http://127.0.0.1:" + this.address().port + base);
});
