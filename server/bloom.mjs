import { parse } from "parse5";
import { bloomMetadata, supportsAtlas } from "../public/js/bloom.js";

const maxSize = 5 * 1024 * 1024;
const attr = (el, key) => el.attrs?.find(a => a.name === key)?.value || "";
const classes = el => attr(el, "class").split(/\s+/);
const skip = new Set(["script","style","iframe","object","template","svg","noscript","audio","video"]);

function text(el, depth = 0) {
  if (depth > 100) throw Error("Excessive nesting");
  if (el.nodeName === "#text") return el.value.replace(/\s+/g, " ");
  if (skip.has(el.tagName)) return "";
  if (el.tagName === "br") return "\n";
  return (el.childNodes || []).map(child => text(child, depth + 1)).join("") + (["p","div"].includes(el.tagName) ? "\n" : "");
}

function imageName(el) {
  const bg = attr(el, "style").match(/background-image\s*:\s*url\(\s*(?:'([^']+)'|"([^"]+)"|([^)'"]+))\s*\)/i);
  const source = el.tagName === "img" ? attr(el, "src") : bg && (bg[1] || bg[2] || bg[3]);
  if (!source) return;
  const name = decodeURIComponent(source);
  if (name.length > 512 || /[\\/%?#:\x00-\x1f]/.test(name) || !/\.(png|jpe?g|webp|gif|svg)$/i.test(name))
    throw Error("Unsupported Bloom image");
  return encodeURIComponent(name).replace(/'/g, "%27");
}

// Extract only visible text and same-book image filenames. Never serve upstream markup or styles.
export function parseBloom(html, folder, story) {
  const pages = [], credits = new Set();
  let language, license;
  function walk(node, page, depth, inText = false) {
    if (depth > 100) throw Error("Excessive nesting");
    if (!node.tagName || skip.has(node.tagName)) return;
    if (node.tagName === "body") language = attr(node, "data-l1");
    const names = classes(node);
    if (names.some(c => ["bloom-imageDescription","bloom-writeOnly","bloom-visibility-code-off"].includes(c))) return;
    if (names.includes("bloom-page")) {
      if (pages.length >= 500) throw Error("Too many Bloom pages");
      page = {images:[], text:"", sourcePage:pages.length + 1};
      pages.push(page);
      if (names.includes("numberedPage")) story?.push(page);
    }
    const key = attr(node, "data-book");
    if (!page && key === "copyright") credits.add(text(node).trim());
    if (!page && key === "licenseUrl") {
      const match = text(node).trim().match(/^https?:\/\/creativecommons\.org\/licenses\/(by(?:-nc)?(?:-sa)?)\/([34])\.0\/?$/i);
      if (/^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/?$/i.test(text(node).trim())) license = "cc0-1-0";
      if (match) license = "cc-" + match[1].toLowerCase() + "-" + match[2] + "-0";
    }
    if (page) {
      const lang = attr(node, "lang");
      if (names.includes("bloom-editable") && lang && lang !== "*" && language &&
          lang.split("-")[0] !== language.split("-")[0] && !names.includes("bloom-metaData")) return;
      if (names.includes("bloom-editable") && !names.includes("bloom-visibility-code-on") &&
          attr(node, "lang") !== language && attr(node, "lang") !== "*") return;
      if (!inText && (names.includes("bloom-editable") || attr(node, "data-derived"))) {
        inText = true;
        const value = text(node).replace(/ *\n */g, "\n").trim();
        if (value) page.text += (page.text ? "\n\n" : "") + value;
      }
      const name = imageName(node);
      if (name) {
        if (page.images.length >= 24) throw Error("Too many images");
        page.images.push({src:folder + name, alt:attr(node, "alt")});
        const credit = [attr(node, "data-creator"), attr(node, "data-copyright"), attr(node, "data-license")].filter(Boolean);
        if (credit.length) credits.add(credit.join(" · "));
      }
    }
    for (const child of node.childNodes || []) walk(child, page, depth + 1, inText);
  }
  const doc = parse(html);
  for (const node of doc.childNodes) walk(node, null, 0);
  const readable = pages.filter(page => page.images.length || page.text);
  if (readable.length < 2 || !readable.some(p => p.text)) throw Error("No readable pages");
  return {pages:readable, language, license, credits:[...credits].filter(Boolean).map(name => ({role:"Rights", name}))};
}

export async function readBloom(id, signal, request = fetch) {
  const metadata = await bloomMetadata(id, signal, request);
  if (!supportsAtlas(metadata)) return null;
  const {folder} = metadata;
  const response = await request(folder + "index.htm", {signal, redirect:"error", credentials:"omit"});
  if (!response.ok || Number(response.headers.get("content-length")) > maxSize) throw Error("Bloom HTML unavailable");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxSize) throw Error("Bloom HTML too large");
    chunks.push(chunk);
  }
  return {folder, ...parseBloom(Buffer.concat(chunks).toString("utf8"), folder)};
}

export function bloomHandler(books) {
  const ids = new Set(books.filter(b => b.source_id === "bloom").map(b => b.id.slice(6)));
  return async (res, path) => {
    res.setHeader("Cache-Control", "private, no-store");
    const id = /^([a-zA-Z0-9]{10})\.json$/.exec(path)?.[1];
    if (!ids.has(id)) return res.writeHead(404).end();
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const data = await readBloom(id, AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]));
      if (!data) return res.writeHead(403).end();
      res.writeHead(200, {"Content-Type":"application/json", "X-Content-Type-Options":"nosniff"});
      res.end(JSON.stringify(data));
    } catch {
      if (!res.destroyed) res.writeHead(502).end();
    }
  };
}
