import { pageZoom } from "./zoom.js";
import { prepareTranslation, translationPage, hideTranslation } from "./translation.js";
import { showDetails, cancelHeading } from "./book.js";
import { startCatalog } from "./catalog.js";
import { t } from "./catalog-language.js";
import { scanPageUrl } from "./scan-page.js";
import { fillSource } from "./source-card.js";
import { readStored, storageKey } from "./storage.js";
import { $, get } from "./ui.js";

const viewer = $("#page-viewer");
const paper = $(".viewer-paper");
const prev = $(".viewer-prev"), next = $(".viewer-next");
const zoom = pageZoom(paper, direction => (direction < 0 ? prev : next).click());
const loading = $(".viewer-loading"), error = $(".viewer-error");
const strip = $("#page-previews"), folio = $(".viewer-folio");
const thumbnails = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const image = entry.target;
    image.src = image.dataset.src;
    thumbnails.unobserve(image);
  }
}, {root:strip, rootMargin:"0px 60px"});
let pending;

function close() {
  pending = null;
  translationPage(null);
  hideTranslation();
  cancelHeading();
  thumbnails.disconnect();
  strip.replaceChildren();
  strip.hidden = true;
  zoom.reset();
  viewer.close();
  paper.replaceChildren();
}

function preview(book, library, back, refresh, initialPage) {
  fillSource(viewer, book, library, back, refresh);
  showDetails(book);
  const work = {
    ...book, source_identifier: book.id.slice(book.source_id.length + 1),
    original_url: new URL("book/index.html", book.source_url).href,
  };
  const position = "position." + book.id;
  const start = initialPage ?? readStored(position);
  const details = viewer.querySelector("details");
  let page = 0;
  const wide = matchMedia("(min-width: 761px) and (min-height: 580px)").matches;
  details.open = false;
  folio.querySelector("span").textContent = "";
  prepareTranslation(book);
  viewer.showModal();

  function previews(visible) {
    strip.hidden = !visible;
    folio.setAttribute("aria-expanded", String(visible));
    folio.title = t(visible ? "Скрыть миниатюры" : "Показать миниатюры");
    if (!visible) return;
    // Unknown-length editions grow as the reader advances.
    const count = book.pages || page + 1;
    for (let n = strip.children.length + 1; n <= count; n++) {
      const button = document.createElement("button"), image = new Image();
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.dataset.src = scanPageUrl(work, n, true);
      image.onerror = () => { image.hidden = true; };
      button.setAttribute("aria-label", t("Страница ") + n);
      button.append(image, String(n));
      button.onclick = () => { if (n !== page) turn(n); };
      strip.append(button);
      thumbnails.observe(image);
    }
    strip.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const current = strip.children[page - 1];
    if (current) {
      current.setAttribute("aria-current", "page");
      strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
      strip.scrollTop = current.offsetTop - (strip.clientHeight - current.offsetHeight) / 2;
    }
  }
  previews(false);
  folio.onclick = () => previews(strip.hidden);

  function controls() {
    prev.disabled = !!pending || page <= 1;
    next.disabled = !!pending || !page || page === book.pages;
    folio.disabled = !page;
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
      const first = !page;
      page = number;
      image.draggable = false;
      paper.replaceChildren(image);
      zoom.fit();
      translationPage(image.src);
      if ((first && wide) || !strip.hidden) previews(true);
      folio.querySelector("span").textContent = t("Страница ") + page + (book.pages ? t(" из ") + book.pages : "");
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
      translationPage(paper.querySelector("img")?.src, false);
      controls();
      if (!page && number !== 1) turn(1);
    };
    image.src = scanPageUrl(work, number);
  }

  prev.onclick = () => turn(page - 1);
  next.onclick = () => turn(page + 1);
  viewer.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest("textarea,select")) return;
    if (zoom.key(event)) return;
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
