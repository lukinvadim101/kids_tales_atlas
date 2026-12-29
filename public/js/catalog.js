import { filterBooks } from "./filters.js";
import { displayDate, listBookmarks, resolveBookmarks, showSource } from "./source-card.js";
import { countryName, term } from "./catalog-terms.js";
import { t, locale, setupLanguage } from "./catalog-language.js";
import { Globe3DProvider } from "./globe.js";
import { setupYears } from "./years.js";
import { groupPlaces } from "./map.js";
import { bookCard } from "./book-card.js";
import { $, get, hydrate, lang, setLanguageNames } from "./ui.js";

let mode, sources, localize, aliases;
const filterKeys = ["source", "genre", "language", "place"];
const form = $("#filters"), shelf = $("#shelf"), notice = $("#notice");
let books = [], generation = 0, lastBook, returnScroll = 0;

const pageSize = 48;
let entries = [], matches = [], page = 1;
const order = new Intl.Collator(locale, {numeric:true});

function fill(select, values, label) {
  const choices = [...new Set(values)].map(value => [label(value), value]);
  choices.sort(([a], [b]) => order.compare(a, b));
  for (const [name, value] of choices) select.append(new Option(name, value));
}

const place = $("#place"), source = $("#source"), genre = $("#genre"), language = $("#language");

function groupedGenres(keys) {
  const groups = new Map(["Уровни чтения", "Темы и форматы", "Списки Bloom", "Книжные полки Bloom"].map(key => [key, []]));
  for (const key of keys) {
    const section = key.startsWith("Bookshelf: ") ? "Книжные полки Bloom" :
      key.startsWith("List: ") ? "Списки Bloom" : /^Level [1-4]$/.test(key) ? "Уровни чтения" : "Темы и форматы";
    groups.get(section).push(key);
  }
  for (const [label, values] of groups) {
    const group = document.createElement("optgroup");
    group.label = t(label);
    fill(group, values, key => term(key).replace(/^[^·]+ · /, ""));
    genre.append(group);
  }
}

// Keep the complete, sorted menus outside the live selects. Some native
// pickers still list hidden options, including empty optgroups.
const menus = new Map();
function updateOptions(select, counts) {
  const current = select.value;
  const menu = document.createDocumentFragment();
  let group;
  for (const {value, label, section} of menus.get(select)) {
    const count = counts.get(value) || 0;
    if (value && !count) {
      // A year change can leave the active filter without matches. Keep
      // its label in the closed control so the user can see what to clear.
      if (value === current) {
        const selected = new Option(label, value);
        selected.hidden = selected.disabled = true;
        menu.append(selected);
      }
      continue;
    }
    if (section && group?.label !== section) {
      group = document.createElement("optgroup");
      group.label = section;
      menu.append(group);
    }
    const option = new Option(count ? label + " · " + count : label, value);
    (section ? group : menu).append(option);
  }
  select.replaceChildren(menu);
  select.value = current;
}

function subcollections(value = genre.value) {
  const names = new Set();
  const originals = new Set();
  for (const book of entries) {
    for (const name of book.genres) {
      if (book.source_id === "icdl") originals.add(name);
      names.add(name);
    }
  }
  genre.replaceChildren(new Option(t("Все подколлекции"), ""));
  if (source.value === "bloom") groupedGenres(names);
  else fill(genre, names, key => originals.has(key) ? key : term(key));
  genre.value = names.has(value) ? value : "";
  genre.disabled = !names.size;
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
let displayYears;
const unknown = "unknown";

function collectionFilters(country = place.value, code = language.value, category = genre.value) {
  const gdl = source.value === "gdl", bloom = source.value === "bloom";
  entries = source.value ? books.filter(book => book.source_id === source.value) : books;
  subcollections(category);
  language.replaceChildren(new Option(t("Все языки"), ""));
  const codes = new Set(entries.flatMap(book => book.languages));
  const labels = new Map();
  for (const key of codes) {
    const label = lang(key);
    labels.set(label, (labels.get(label) || 0) + 1);
  }
  fill(language, codes, key => {
    const label = lang(key);
    return labels.get(label) > 1 ? label + " (" + key + ")" : label;
  });
  language.value = code;
  if (language.selectedIndex < 0) language.value = "";
  place.replaceChildren(new Option(t("Все страны"), ""));
  fill(place, entries.flatMap(book => book.places.map(p => p.country)), countryName);
  if (entries.some(book => !book.places.length))
    place.add(new Option(t("Страна неизвестна"), unknown));
  place.value = country;
  if (place.selectedIndex < 0) place.value = "";
  for (const select of [genre, language, place]) {
    menus.set(select, Array.from(select.options, option => ({
      value:option.value, label:option.textContent, section:option.closest("optgroup")?.label,
    })));
  }
  $("#year-label").textContent = t(bloom || gdl ? "Год" :
    source.value ? "Годы издания" : "Годы издания или добавления в библиотеку");
  displayYears = setupYears(entries, updateFilters, gdl || bloom);
}

function catalogHash() {
  if (!books.length || !displayYears) return "#catalog";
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
  const allYears = from.value === from.min && to.value === to.max;
  const result = filterBooks(entries, {
    genre:genre.value, language:language.value, place:place.value,
    from:allYears ? null : from.valueAsNumber, to:to.valueAsNumber,
  });
  const { candidates, timeline } = result;
  matches = result.matches;
  groups = groupPlaces(candidates);
  updateOptions(genre, result.genres);
  updateOptions(language, result.languages);
  const countries = new Map([...groups].map(([name, group]) => [name, group.workIds.size]));
  countries.set(unknown, candidates.filter(book => !book.places.length).length);
  countries.set("", candidates.length);
  updateOptions(place, countries);
  displayYears(timeline, matches);
  syncGlobe();
  $("#count").textContent = matches.length ? t("Найдено книг: ") + matches.length : t("По этим условиям книг не найдено.");
  $("#random").disabled = !matches.length;
  $("#reset-filters").disabled = allYears && !source.value && !genre.value && !language.value && !place.value;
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
    const bloom = book.source_id === "bloom", gdl = book.source_id === "gdl";
    const level = (gdl || bloom) && book.genres.find(name => /^(Level |Decodable|Emergent Readers|Read Aloud)/.test(name));
    const region = book.places[0];
    const metadata = [
      t(sources[book.source_id]), level && term(level), ...book.languages.map(lang),
      bloom && (book.places.map(p => countryName(p.country)).join(", ") || t("Страна неизвестна")),
      gdl && (region ? term(region.role) + " — " + countryName(region.country) : t("Страна неизвестна")),
      displayDate(book), !bloom && book.minutes && "≈ " + book.minutes + t(" мин"),
      gdl && !book.h5p && t("Открыть на сайте библиотеки") + " ↗",
    ].filter(Boolean).join(" · ");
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
  if (event?.target === source) {
    collectionFilters();
  }
  if (from.valueAsNumber > to.valueAsNumber) {
    if (event?.target === from) to.value = from.value;
    else from.value = to.value;
  }
  page = 1;
  history.replaceState(null, "", catalogHash());
  draw();
}
form.onreset = event => {
  event.preventDefault();
  source.value = "";
  collectionFilters("", "", "");
  updateFilters();
  globe?.reset();
};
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
  let [path, query] = location.hash.split("?");
  if (path.startsWith("#story/") && Object.hasOwn(aliases, path.slice(7))) {
    // The retained edition may have a different layout and page numbering.
    path = "#story/" + aliases[path.slice(7)];
    query = "";
    history.replaceState(history.state, "", path);
  }
  const reading = path.startsWith("#story/");
  mode.close?.();
  $("#source-card").hidden = true;
  $("#catalog-marks").open = false;
  bookmarks();
  if (reading && !lastBook) returnScroll = window.scrollY;
  const entry = reading && books.find(book => book.href === path);
  const preview = mode.preview && entry && !entry.reader &&
    (entry.source_id === "gdl" ? entry.h5p : entry.source_id === "bloom" || entry.cover_reference_url);
  $("#catalog").hidden = reading && !preview;
  notice.hidden = true;
  $("#retry-book").hidden = true;
  if (!reading) {
    const params = new URLSearchParams(query);
    page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
    source.value = params.get("source") || "";
    if (source.selectedIndex < 0) source.value = "";
    collectionFilters(params.get("place") || "", params.get("language") || "", params.get("genre") || "");
    from.value = params.get("yearFrom") || from.min;
    to.value = params.get("yearTo") || to.max;
    if (from.valueAsNumber > to.valueAsNumber) to.value = from.value;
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
    aliases = catalog.aliases || {};
    resolveBookmarks(aliases);
    localize = catalog.localize && mode.localizeCards;
    setLanguageNames(catalog.languageNames);
    books = catalog.books.map(book => ({
      sortTitle: book.title.replace(/^[^\p{L}\p{N}]+/u, ""),
      ...book, href: "#story/" + book.id,
      minutes: book.pages ? Math.ceil(book.pages / 2) : null,
    })).sort((a,b) => order.compare(a.sortTitle, b.sortTitle));
    fill($("#source"), Object.keys(sources), id => t(sources[id]));
    window.addEventListener("hashchange", route);
    await route();
    mountGlobe().catch(() => { $(".planet").hidden = true; });
  } catch (error) {
    $("#count").textContent = error.message;
  }
}
