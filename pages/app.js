import { prepareTranslation, translationPage, hideTranslation } from "./translation.js";
import { startCatalog } from "./catalog.js";
import { t } from "./catalog-language.js";
import { scanPageUrl } from "./scan-page.js";
import { fillSource } from "./source-card.js";
import { readStored, storageKey } from "./storage.js";
import { $, get } from "./ui.js";

const viewer = $("#page-viewer");
const stage = $(".viewer-stage"), paper = $(".viewer-paper");
const prev = $(".viewer-prev"), next = $(".viewer-next"), zoom = $(".viewer-zoom");
const loading = $(".viewer-loading"), error = $(".viewer-error");
let pending;

function close() {
  pending = null;
  translationPage(null);
  hideTranslation();
  viewer.close();
  paper.replaceChildren();
}

function preview(book, library, back, refresh, initialPage) {
  fillSource(viewer, book, library, back, refresh);
  const work = {
    ...book, source_identifier: book.id.slice(book.source_id.length + 1),
    original_url: new URL("book/index.html", book.source_url).href,
  };
  const position = "position." + book.id;
  const start = initialPage ?? readStored(position);
  const details = viewer.querySelector("details");
  let page = 0, touch;
  details.open = false;
  $(".viewer-folio").textContent = "";
  prepareTranslation(book);
  viewer.showModal();

  function magnify(on) {
    stage.classList.toggle("magnified", on);
    zoom.setAttribute("aria-pressed", String(on));
    paper.scrollTo(0, 0);
  }

  function controls() {
    prev.disabled = !!pending || page <= 1;
    next.disabled = !!pending || !page || page === book.pages;
    zoom.disabled = !page;
    loading.hidden = !pending;
  }

  function turn(number) {
    if (pending || number < 1 || (book.pages && number > book.pages)) return;
    details.open = false;
    error.hidden = true;
    translationPage(null);
    const image = pending = new Image();
    controls();
    image.alt = book.title + t(", страница ") + number;
    image.referrerPolicy = "no-referrer";
    image.onload = () => {
      if (pending !== image) return;
      pending = null;
      page = number;
      magnify(false);
      paper.replaceChildren(image);
      translationPage(image.src);
      $(".viewer-folio").textContent = t("Страница ") + page + (book.pages ? t(" из ") + book.pages : "");
      history.replaceState(history.state, "", book.href + "?page=" + page);
      try { localStorage.setItem(storageKey(position), String(page)); } catch {}
      controls();
    };
    image.onerror = () => {
      if (pending !== image) return;
      pending = null;
      // Many ICDL entries omit a page count. Keep the last readable scan on screen.
      error.querySelector("span").textContent = !book.pages && page && number > page
        ? t("Конец книги или следующая страница недоступна.")
        : t("Не удалось загрузить скан из библиотеки.");
      error.querySelector("button").onclick = () => turn(number);
      error.hidden = false;
      translationPage(paper.querySelector("img")?.src);
      controls();
      if (!page && number !== 1) turn(1);
    };
    image.src = scanPageUrl(work, number);
  }

  prev.onclick = () => turn(page - 1);
  next.onclick = () => turn(page + 1);
  zoom.onclick = () => magnify(!stage.classList.contains("magnified"));
  paper.onclick = event => { if (event.target.tagName === "IMG") zoom.click(); };
  paper.ontouchstart = event => {
    touch = event.touches.length === 1 && !stage.classList.contains("magnified") ? event.touches[0] : null;
  };
  paper.ontouchend = event => {
    if (!touch || event.touches.length) return;
    const end = event.changedTouches[0], dx = end.clientX - touch.clientX;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(end.clientY - touch.clientY))
      (dx < 0 ? next : prev).click();
    touch = null;
  };
  viewer.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest("textarea,select")) return;
    if (event.key === "ArrowLeft") prev.click();
    if (event.key === "ArrowRight") next.click();
  };
  viewer.oncancel = event => {
    event.preventDefault();
    if (details.open) details.open = false;
    else if (!$("#page-translation").hidden) hideTranslation();
    else back();
  };
  viewer.onclick = event => {
    if (event.target === viewer) back();
    else if (!details.contains(event.target)) details.open = false;
  };
  turn(Number.isSafeInteger(start) && start > 0 && (!book.pages || start <= book.pages) ? start : 1);
}

await startCatalog({ load: () => get("./catalog.json"), preview, close });
