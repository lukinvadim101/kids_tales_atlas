import { startCatalog } from "./catalog.js";
import { sampleBook, sampleId } from "./peter-rabbit.js";
import { closeReader, showScanReader } from "./reader.js";
import { $, get } from "./ui.js";
import { locale, t } from "./catalog-language.js";

function showCatalogBookmarks(books) {
  const list = $("#catalog-marks ul");
  const byId = new Map(books.map(book => [book.id, book]));
  byId.set(sampleId, byId.get(sampleId) || sampleBook);
  try {
    const ids = new Set(Object.keys(localStorage).filter(key => /^(kids-tales-echo|world-story-atlas)\.scan\./.test(key)).map(key => key.split(".scan.")[1]));
    for (const id of ids) {
      const book = byId.get(id);
      if (!book) continue;
      let state;
      try { state = JSON.parse(localStorage.getItem("kids-tales-echo.scan." + id) || localStorage.getItem("world-story-atlas.scan." + id)); } catch { continue; }
      if (!Array.isArray(state?.marks)) continue;
      for (const n of state.marks.filter(n => Number.isInteger(n) && n > 0).sort((a,b) => a-b)) {
        const link = document.createElement("a");
        link.href = "#story/" + id + "?page=" + n;
        link.textContent = book.title + t(" · стр. ") + n;
        list.appendChild(document.createElement("li")).append(link);
      }
    }
  } catch {}
}

const catalogLabels = new Map();
async function localizeCards(batch, shelf, isCurrent) {
  const cards = [...shelf.children];
  for (let start = 0; start < batch.length; start += 8) {
    if (!isCurrent() || $("#catalog").hidden) return;
    const group = batch.slice(start,start + 8);
    const params = new URLSearchParams({lang:locale});
    for (const book of group) if (!catalogLabels.has(book.id)) params.append("id",book.id);
    if (params.has("id")) {
      try {
        const labels = await get("/api/catalog-labels?" + params);
        for (const [id,value] of Object.entries(labels)) catalogLabels.set(id,value);
      } catch { return; }
    }
    if (!isCurrent()) return;
    group.forEach((book,index) => {
      const value = catalogLabels.get(book.id);
      if (!value) return;
      const card = cards[start + index];
      card.querySelector("h2").textContent = value.title;
      const author = card.querySelector(".book-author");
      if (author) author.textContent = value.author;
    });
  }
}
await startCatalog({
  load: () => get("/api/catalog"),
  bookmarks: showCatalogBookmarks,
  localizeCards,
  close: closeReader,
  async detail(id) {
    const record = get("/api/stories/" + encodeURIComponent(id || sampleId));
    if (!id || id === sampleId) return { ...sampleBook, ...await record.catch(() => sampleBook) };
    return record;
  },
  show: showScanReader,
});
