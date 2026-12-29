import { readStored, storageKey } from "./storage.js";
import { $, lang } from "./ui.js";
import { t } from "./catalog-language.js";
import { countryName, term } from "./catalog-terms.js";

const key = storageKey("books");
const stored = readStored("books");
const marks = new Set(Array.isArray(stored) ? stored : []);

// Resolve saved book links in memory without rewriting existing device data.
export function resolveBookmarks(aliases) {
  for (const id of [...marks]) {
    if (!Object.hasOwn(aliases, id)) continue;
    marks.delete(id);
    marks.add(aliases[id]);
  }
}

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

export function licenseLink(id) {
  const link = document.createElement("a");
  const code = id.slice(3, -4), version = id.slice(-3).replace("-", ".");
  link.textContent = "CC " + code.toUpperCase() + " " + version + " ↗";
  link.href = "https://creativecommons.org/licenses/" + code + "/" + version + "/";
  if (id === "cc0-1-0") {
    link.textContent = "CC0 1.0 ↗";
    link.href = "https://creativecommons.org/publicdomain/zero/1.0/";
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

export function showSource(book, library, back, refresh) {
  const card = $("#source-card");
  fillSource(card, book, library, back, refresh);
  const info = card.querySelector(".source-info");
  if (book.details?.publisher) info.append(" · " + book.details.publisher);
  if (book.details?.license) info.append(" · ", licenseLink(book.details.license));
  card.hidden = false;
  card.querySelector("h1").focus();
}

export function displayDate(book) {
  return book.yearFrom === book.yearTo ? book.yearFrom : [book.yearFrom, book.yearTo].join("–");
}

export function fillSource(card, book, library, back, refresh) {
  const title = card.querySelector("h1");
  title.textContent = book.title;
  card.querySelector(".source-author").textContent = book.author;
  card.querySelector(".source-library").textContent = library;
  card.querySelector(".source-info").textContent = [
    ...book.languages.map(lang), displayDate(book),
    book.source_id === "bloom" && t("Страниц") + " " + book.pages,
    ...book.genres.map(term), ["gdl", "bloom"].includes(book.source_id) && !book.places.length && t("Страна неизвестна"),
    ...book.places.map(place => countryName(place.country) + " (" + term(place.role) + ")"),
  ].filter(Boolean).join(" · ");
  card.querySelector(".source-open").href = book.source_url;
  card.querySelector(".source-back").onclick = back;
  const toggle = card.querySelector(".source-save");
  const status = card.querySelector('[role="status"]');
  status.textContent = "";
  function update() {
    const label = t(marks.has(book.id) ? "Удалить закладку" : "Добавить закладку");
    if (toggle.querySelector("svg")) {
      toggle.title = label;
      toggle.setAttribute("aria-label", label);
      toggle.setAttribute("aria-pressed", String(marks.has(book.id)));
    } else toggle.textContent = label;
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
}
