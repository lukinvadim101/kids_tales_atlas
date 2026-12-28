import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const base = "/world-story-atlas/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".jpg": "image/jpeg" };

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/") return res.writeHead(302, { location: base }).end();
  const file = pathname.slice(base.length) || "index.html";
  if (!pathname.startsWith(base) || !/^[\w/-]+\.[a-z]+$/.test(file) || file.startsWith("/"))
    return res.writeHead(404).end();
  try {
    const data = await readFile(new URL("../dist/" + file, import.meta.url));
    res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(Number(process.env.PORT || 4180), "127.0.0.1", function () {
  console.log("Preview http://127.0.0.1:" + this.address().port + base);
});
