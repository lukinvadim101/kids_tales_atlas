import { cleanOutput } from "./text.js";
import { t } from "./catalog-language.js";

const origin = "https://content.digitallibrary.io";
const maxBytes = 4 * 1024 * 1024;

// Read only the illustrated text, never insert H5P markup or run its scripts.
function plain(value) {
  if (typeof value !== "string") return "";
  return cleanOutput(value.replace(/\s+/g, " ").replace(/<\/p\s*>/gi, "\n\n")
    .replace(/<br\s*\/?\s*>/gi, "\n").replace(/<[^>]+>/g, ""));
}

export function parseGdl(data, id) {
  if (!Number.isSafeInteger(id) || id < 1 || String(data.id) !== String(id) ||
      data.library?.name !== "H5P.InteractiveBookSimple") throw Error("Unexpected GDL book");
  const { chapters, bookCover } = JSON.parse(data.params);
  if (!Array.isArray(chapters) || !chapters.length || chapters.length > 500) throw Error("Invalid GDL chapters");
  const pages = chapters.map(chapter => {
    const images = [], paragraphs = [];
    for (const { content } of chapter.params.content) {
      const { library, params } = content;
      if (library.startsWith("H5P.AdvancedText ")) {
        const text = plain(params.text);
        if (text) paragraphs.push(text);
      } else if (library.startsWith("H5P.Image ")) {
        const path = params.file.path;
        if (typeof path !== "string" || !/^images\/[\w .()-]+\.(?:jpe?g|png|webp|gif)$/i.test(path))
          throw Error("Invalid GDL image");
        images.push({ src: origin + "/wp-content/uploads/h5p/content/" + id + "/" + path, alt: plain(params.alt) });
      }
    }
    if (!paragraphs.length && !images.length) throw Error("Unsupported GDL page");
    return { images, text: paragraphs.join("\n\n") };
  });
  const credits = (bookCover?.contributors || []).map(c => ({ role: plain(c.type), name: plain(c.name) }))
    .filter(c => c.name);
  return { pages, credits, publisher: plain(bookCover?.publisher) };
}

export async function loadGdl(id, signal, request = fetch) {
  if (!Number.isSafeInteger(id) || id < 1) throw Error("Invalid GDL book");
  const response = await request(origin + "/wp-json/content-api/v1/h5p/" + id, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body) throw Error("GDL unavailable");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let body = "", size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw Error("GDL response too large");
    }
    body += decoder.decode(value, { stream:true });
  }
  return parseGdl(JSON.parse(body + decoder.decode()), id);
}

export function renderChapter(page, book) {
  const sheet = document.createElement("article");
  sheet.className = "gdl-sheet";
  sheet.lang = book.languages[0];
  sheet.tabIndex = 0;
  if (page.images.length) {
    const art = document.createElement("div");
    for (const { src, alt } of page.images) {
      const image = new Image();
      image.alt = alt;
      image.referrerPolicy = "no-referrer";
      image.onerror = () => {
        const link = document.createElement("a");
        link.href = book.source_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = t("Открыть на сайте библиотеки") + " ↗";
        image.replaceWith(link);
      };
      image.src = src;
      art.append(image);
    }
    sheet.append(art);
  }
  if (page.text) {
    const text = document.createElement("p");
    text.dir = "auto";
    text.textContent = page.text;
    sheet.append(text);
  }
  return sheet;
}
