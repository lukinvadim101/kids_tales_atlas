import { $, lang } from "./ui.js";
import { t } from "./catalog-language.js";
import { countryName, term } from "./catalog-terms.js";

const key = "kids-tales-echo.books";
const marks = new Set();
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(stored)) for (const id of stored) marks.add(id);
} catch { /* Storage may be unavailable in private browsing. */ }

export function listBookmarks(books) {
  const list = $("#catalog-marks ul");
  list.replaceChildren();
  for (const book of books) {
    if (!marks.has(book.id)) continue;
    const a = document.createElement("a");
    a.href = book.href;
    a.textContent = book.title;
    list.appendChild(document.createElement("li")).append(a);
  }
}

export function showSource(book, library, back, refresh) {
  const card = $("#source-card");
  const title = card.querySelector("h1");
  title.textContent = book.title;
  card.querySelector(".source-author").textContent = book.author;
  card.querySelector(".source-library").textContent = library;
  const date = book.yearFrom === book.yearTo ? book.yearFrom : [book.yearFrom, book.yearTo].join("–");
  card.querySelector(".source-info").textContent = [
    ...book.languages.map(lang), date, ...book.genres.map(term),
    ...book.places.map(place => countryName(place.country) + " (" + term(place.role) + ")"),
  ].filter(Boolean).join(" · ");
  card.querySelector(".source-open").href = book.source_url;
  card.querySelector(".source-back").onclick = back;
  const toggle = card.querySelector(".source-save");
  const status = card.querySelector('[role="status"]');
  status.textContent = "";
  function update() {
    toggle.textContent = t(marks.has(book.id) ? "Удалить закладку" : "Добавить закладку");
  }
  toggle.onclick = () => {
    if (marks.has(book.id)) marks.delete(book.id);
    else marks.add(book.id);
    try { localStorage.setItem(key, JSON.stringify([...marks])); }
    catch { status.textContent = t("Не удалось сохранить закладку."); }
    update();
    refresh();
  };
  update();
  card.hidden = false;
  title.focus();
}
