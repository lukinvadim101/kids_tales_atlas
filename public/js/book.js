import { $, lang } from "./ui.js";
import { t } from "./catalog-language.js";
import { countryName, term } from "./catalog-terms.js";
import { readStored, storageKey } from "./storage.js";
import { translateOnline } from "./text.js";
import { licenseLink } from "./source-card.js";
import { titles } from "./editions.js";

export function showDetails(book) {
  const info = $("#page-viewer .source-info");
  const d = book.details || {};
  const dates = [...new Set([book.yearFrom, book.yearTo].filter(Boolean))].join("–");
  const fields = [
    ["Название", book.title], ["Автор", book.author], ["Иллюстрации", d.illustrator],
    ["Перевод", d.translator], ["Издательство", d.publisher], [["bloom", "gdl"].includes(book.source_id) ? "Год" : "Год издания", d.published || dates],
    ["Страна издания", d.country && countryName(d.country)], ["Язык оригинала", book.languages.map(lang).join(", ")],
    ["Страниц", book.pages], ["Подколлекции", book.genres.map(term).join(", ")], ["ISBN", d.isbn],
    ["Предоставлено", d.contributor],
    ...(book.credits || []).filter(c => c.role !== "Author").map(c => [term(c.role || "Contributor"), c.name]),
    ["Страна", ["gdl", "bloom"].includes(book.source_id) && !book.places.length && t("Страна неизвестна")],
    ...book.places.map(place => [term(place.role), countryName(place.country)]),
  ];
  info.replaceChildren();
  for (const [label, value] of fields) {
    if (!value) continue;
    const key = document.createElement("dt"), detail = document.createElement("dd");
    key.textContent = t(label);
    detail.textContent = value;
    detail.dir = "auto";
    info.append(key, detail);
  }
  if (d.license) {
    const key = document.createElement("dt"), detail = document.createElement("dd");
    key.textContent = t("Лицензия");
    detail.append(licenseLink(d.license));
    if (book.source_id === "bloom") detail.append(" · " + t("Формат адаптирован для атласа"));
    info.append(key, detail);
  }
}

let pending;
export function cancelHeading() {
  pending?.abort();
  pending = null;
}

export async function showHeading(book, to) {
  cancelHeading();
  const from = book.languages[0];
  const key = "heading." + book.id + "." + to;
  const saved = titles[book.id]?.[to] || readStored(key);
  function display({ title, author }) {
    const heading = $("#viewer-title"), credit = $(".viewer-credit .source-author");
    heading.textContent = title;
    credit.textContent = author;
    heading.title = book.title;
    credit.title = book.author;
  }
  display(book);
  if (!from || !to || from === to) return;
  if (typeof saved?.title === "string" && typeof saved.author === "string") return display(saved);
  const current = pending = new AbortController();
  const signal = AbortSignal.any([current.signal, AbortSignal.timeout(15000)]);
  try {
    const title = await translateOnline(book.title, from, to, signal);
    signal.throwIfAborted();
    display({title, author:book.author});
    let author = book.author;
    const sameScript = to === "ru" ? /\p{Script=Cyrillic}/u : /\p{Script=Latin}/u;
    if (author && !sameScript.test(author)) author = await translateOnline(author, from, to, signal);
    signal.throwIfAborted();
    display({title, author});
    localStorage.setItem(storageKey(key), JSON.stringify({title, author}));
  } catch { /* Keep original credits when translation or storage is unavailable. */ }
}
