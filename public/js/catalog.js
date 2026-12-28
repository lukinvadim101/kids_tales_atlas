import { listBookmarks, showSource } from "./source-card.js";
import { countryName, term } from "./catalog-terms.js";
import { t, locale, setupLanguage } from "./catalog-language.js";
import { Globe3DProvider } from "./globe.js";
import { groupPlaces } from "./map.js";
import { bookCard } from "./book-card.js";
import { $, get, hydrate } from "./ui.js";

let mode, sources, localize;
const filterKeys = ["source", "genre", "language", "place"];
const form = $("#filters"), shelf = $("#shelf"), notice = $("#notice");
let books = [], generation = 0, lastBook, returnScroll = 0;

const pageSize = 48;
let matches = [], page = 1;

const languageNames = new Intl.DisplayNames(locale, {type:"language"});
const lang = code => languageNames.of(code) || code;

function fill(select, values, label) {
  const choices = [...new Set(values)].map(value => [label(value), value]);
  choices.sort(([a], [b]) => a.localeCompare(b,locale));
  for (const [name, value] of choices) select.add(new Option(name, value));
}

const place = $("#place"), source = $("#source"), genre = $("#genre");

function subcollections(value = genre.value) {
  const counts = new Map();
  for (const book of books) {
    if (source.value && book.source_id !== source.value) continue;
    for (const name of book.genres) counts.set(name, (counts.get(name) || 0) + 1);
  }
  genre.replaceChildren(new Option(t("Все подколлекции"), ""));
  fill(genre, counts.keys(), key => term(key) + " · " + counts.get(key));
  genre.value = counts.has(value) ? value : "";
  genre.disabled = !counts.size;
}

let globe, groups;

function syncGlobe() {
  if (!globe) return;
  const visible = place.value ? [groups.get(place.value)].filter(Boolean) : [...groups.values()];
  globe.setPlaces(visible.map(group => ({ ...group, workIds:[...group.workIds] })), place.value);
}

async function mountGlobe() {
  const world = await get("./assets/world.json");
  globe = new Globe3DProvider();
  globe.mount($("#globe"), world, country => {
    if (country ? !groups.has(country) : !place.value) return;
    place.value = country && country !== place.value ? country : "";
    updateFilters();
    if (country) place.scrollIntoView({block:"nearest"});
  });
  groups ??= groupPlaces(books);
  syncGlobe();
  $("#globe-in").onclick = () => globe.zoom(1.2);
  $("#globe-out").onclick = () => globe.zoom(1 / 1.2);
}

const from = $("#yearFrom"), to = $("#yearTo");
function displayYears() {
  const span = Number(to.max) - Number(from.min) || 1;
  for (const [input, prop] of [[from, "--start"], [to, "--end"]]) {
    $(".year-track").style.setProperty(prop, 100 * (input.valueAsNumber - Number(from.min)) / span + "%");
    $("output[for=" + input.id + "]").value = input.value;
  }
}
function catalogHash() {
  if (!books.length) return "#catalog";
  const params = new URLSearchParams();
  for (const key of filterKeys) {
    const value = $("#" + key).value;
    if (value) params.set(key, value);
  }
  if (from.value !== from.min) params.set("yearFrom", from.value);
  if (to.value !== to.max) params.set("yearTo", to.value);
  if (page > 1) params.set("page", page);
  return "#catalog" + (params.size ? "?" + params : "");
}

function draw() {
  const collection = $("#source").value;
  const language = $("#language").value;
  const allYears = from.value === from.min && to.value === to.max;
  const candidates = books.filter(book => {
    const yearMatches = allYears || (book.yearFrom != null && book.yearFrom <= to.valueAsNumber && (book.yearTo ?? book.yearFrom) >= from.valueAsNumber);
    return yearMatches && (!collection || book.source_id === collection) &&
      (!language || book.languages.includes(language)) && (!genre.value || book.genres.includes(genre.value));
  });
  // Keep other eligible countries available for switching by clicking the globe surface.
  groups = groupPlaces(candidates);
  const selected = groups.get(place.value);
  matches = place.value ? candidates.filter(book => selected?.workIds.has(book.id)) : candidates;
  syncGlobe();
  $("#count").textContent = matches.length ? t("Найдено книг: ") + matches.length : t("По этим условиям книг не найдено.");
  $("#random").disabled = !matches.length;
  renderPage();
}

shelf.addEventListener("error", event => {
  const image = event.target;
  if (!image.matches(".cover img")) return;
  if (image.dataset.fallback) {
    image.src = image.dataset.fallback;
    delete image.dataset.fallback;
  } else image.hidden = true;
}, true);

let renderVersion = 0;
function renderPage() {
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  page = Math.min(page, pages);
  const batch = matches.slice((page - 1) * pageSize, page * pageSize);
  shelf.replaceChildren();
  shelf.insertAdjacentHTML("beforeend", batch.map(book => {
    const date = book.yearFrom == null ? "" : book.yearFrom === book.yearTo ? String(book.yearFrom) : book.yearFrom + "–" + book.yearTo;
    const metadata = [t(sources[book.source_id]), ...book.languages.map(lang), date, book.minutes && "≈ " + book.minutes + t(" мин")].filter(Boolean).join(" · ");
    return bookCard(book.href, book.cover_reference_url, book.title, metadata, book.author);
  }).join(""));
  const version = ++renderVersion;
  if (localize) mode.localizeCards(batch, shelf, () => version === renderVersion);
  $("#shelf-pages").hidden = pages <= 1;
  $("#shelf-prev").disabled = page === 1;
  $("#shelf-next").disabled = page === pages;
  $("#shelf-folio").textContent = t("Страница ") + page + t(" из ") + pages;
}
function turnShelf(delta) {
  page += delta;
  renderPage();
  history.replaceState(null, "", catalogHash());
  $("#collection").focus();
}
$("#shelf-prev").onclick = () => turnShelf(-1);
$("#shelf-next").onclick = () => turnShelf(1);
$("#random").onclick = () => {
  if (matches.length) location.hash = matches[Math.floor(Math.random() * matches.length)].href;
};

function updateFilters(event) {
  if (event?.target === source) subcollections();
  if (from.valueAsNumber > to.valueAsNumber) {
    if (event?.target === from) to.value = from.value;
    else from.value = to.value;
  }
  displayYears();
  page = 1;
  history.replaceState(null, "", catalogHash());
  draw();
}
form.oninput = updateFilters;
form.onsubmit = event => event.preventDefault();

function bookmarks() {
  listBookmarks(books);
  mode.bookmarks?.(books);
  const list = $("#catalog-marks ul");
  if (!list.childElementCount) list.appendChild(document.createElement("li")).textContent = t("Пока нет закладок.");
}

async function route() {
  const version = ++generation;
  const [path, query] = location.hash.split("?");
  const reading = path.startsWith("#story/");
  mode.close?.();
  $("#source-card").hidden = true;
  $("#catalog-marks").open = false;
  bookmarks();
  if (reading && !lastBook) returnScroll = window.scrollY;
  const entry = reading && books.find(book => book.href === path);
  const preview = mode.preview && entry?.cover_reference_url;
  $("#catalog").hidden = reading && !preview;
  notice.hidden = true;
  $("#retry-book").hidden = true;
  if (!reading) {
    const params = new URLSearchParams(query);
    page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
    for (const key of filterKeys) $("#" + key).value = params.get(key) || "";
    subcollections(params.get("genre"));
    from.value = params.get("yearFrom") || from.min;
    to.value = params.get("yearTo") || to.max;
    if (from.valueAsNumber > to.valueAsNumber) to.value = from.value;
    displayYears();
    draw();

    if (lastBook) {
      shelf.querySelector('a[href="' + CSS.escape(lastBook) + '"]')?.focus({preventScroll:true});
      window.scrollTo(0, returnScroll);
      lastBook = null;
    }
    return;
  }
  lastBook = path;
  notice.hidden = false;
  notice.textContent = t("Открываем книгу…");
  try {
    const id = path.slice(7);
    const n = Number(new URLSearchParams(query).get("page"));
    const initialPage = Number.isSafeInteger(n) && n > 0 ? n : undefined;
    const returnTo = history.state?.catalog || catalogHash();
    history.replaceState({ catalog: returnTo }, "");
    const back = () => { location.hash = returnTo; };
    if (entry && !entry.reader) {
      notice.hidden = true;
      window.scrollTo(0, 0);
      const show = preview ? mode.preview : showSource;
      show(entry, t(sources[entry.source_id]), back, bookmarks, initialPage);
      return;
    }
    if (!mode.detail) throw Error(t("Книга не найдена."));
    const work = await mode.detail(id);
    if (version !== generation) return;
    notice.hidden = true;
    mode.show(work, back, initialPage);
    window.scrollTo(0, 0);
  } catch (error) {
    if (version === generation) {
      notice.textContent = error.message;
      $("#retry-book").hidden = false;
      $("#retry-book").onclick = route;
    }
  }
}

export async function startCatalog(adapter) {
  mode = adapter;
  setupLanguage();
  hydrate();
  try {
    const catalog = await mode.load();
    sources = catalog.sources;
    localize = catalog.localize && mode.localizeCards;
    books = catalog.books.map(book => ({
      ...book, href: "#story/" + book.id,
      minutes: book.pages ? Math.ceil(book.pages / 2) : null,
    })).sort((a,b) => a.title.localeCompare(b.title, locale));
    fill($("#source"), Object.keys(sources), id => t(sources[id]));
    const years = books.flatMap(book => [book.yearFrom, book.yearTo]).filter(Number.isFinite);
    for (const input of [from, to]) {
      input.min = years.length ? Math.min(...years) : 0;
      input.max = years.length ? Math.max(...years) : 0;
    }
    from.value = from.min;
    to.value = to.max;
    displayYears();
    fill($("#place"), books.flatMap(b => b.places.map(p => p.country)).filter(Boolean), countryName);
    fill($("#language"), books.flatMap(b => b.languages), lang);
    window.addEventListener("hashchange", route);
    await route();
    mountGlobe().catch(() => { $(".planet").hidden = true; });
  } catch (error) {
    $("#count").textContent = error.message;
  }
}
