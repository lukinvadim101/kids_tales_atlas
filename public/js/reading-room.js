import { readStored, storageKey } from "./storage.js";
import { openTranslator, translateOnDevice } from "./text.js";
import { cleanScanText, scanParagraphs } from "./scan-text.js";
import { locale, t, requestError } from "./catalog-language.js";
import { GooglePlayer } from "./google-speech.js";
import { icon, lang } from "./ui.js";
import { scanPageUrl, sourceLanguages, targetLanguages } from "./scan-page.js";
import { sampleId, sampleReading } from "./peter-rabbit.js";
import { paintBoxes, renderWords } from "./scan-highlight.js";

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const node = (tag, text) => Object.assign(document.createElement(tag), { textContent: text ?? "" });
const button = (text, action) => Object.assign(node("button", text), { onclick: action });
function choices(select, codes, value) {
  select.replaceChildren(
    ...codes.map((code) => new Option(code === "auto" ? t("Автоматически") : lang(code), code)),
  );
  select.value = codes.includes(value) ? value : codes[0];
}
export function openReadingRoom(work, dismiss, details, initialPage) {
  const room = document.querySelector("#scan-reader"),
    find = (s) => room.querySelector(s);
  const field = find(".room-field"),
    viewport = find(".room-scroll"),
    book = find(".room-book"),
    stage = find("#scan-image"),
    facing = find("#facing-page");
  const panel = find("#scan-translation"),
    result = find("#scan-result"),
    strip = find("#page-strip"),
    info = find("#book-details-panel"),
    prefs = find("#reader-settings"),
    menu = find("#fragment-menu");
  const sourcePicker = find("#scan-source"),
    target = find("#scan-target"),
    font = find("#scan-font"),
    player = new GooglePlayer(),
    play = find("#scan-play");
  const count = work.scan_page_count,
    sample = work.id === sampleId,
    suffix = "scan." + work.id,
    key = storageKey(suffix);
  const saved = readStored(suffix) || {};
  let page = clamp(initialPage || Number(saved.page) || (sample ? 13 : 1), 1, count),
    mode = ["translation", "parallel"].includes(saved.mode) ? "parallel" : "original";
  let zoom = clamp(Number(saved.zoom) || 1, 1, 3),
    active = Number(saved.fragment) || 0,
    marks = new Set(Array.isArray(saved.marks) ? saved.marks : []);
  let onlineApproved = false;
  let ahead, request,
    wordRequest,
    reading,
    image,
    companion,
    side = false,
    disposed = false,
    loading,
    restoreScroll = !initialPage;
  let noticeTimer,
    tapTimer,
    holdTimer,
    gesture,
    lastTap = 0,
    held = false,
    raf,
    session = 0,
    playing = false,
    paused = false;
  const listeners = new AbortController(),
    cache = new Map(),
    originalLang = work.reading_language || work.languages?.[0] || "auto";
  const event = (el, name, fn) => el.addEventListener(name, fn, { signal: listeners.signal });
  const compact = matchMedia("(max-width:940px)");
  const small = () => matchMedia("(max-width:650px)").matches;
  const imageUrl = (n) =>
    sample ? "/assets/peter-rabbit/" + String(n).padStart(4, "0") + ".jpg" : scanPageUrl(work, n);
  const msg = find(".room-message");
  function notice(text, ms = 4800) {
    clearTimeout(noticeTimer);
    msg.textContent = text;
    msg.hidden = !text;
    if (text && ms) noticeTimer = setTimeout(() => (msg.hidden = true), ms);
  }
  function persist() {
    Object.assign(saved, {
      page,
      mode,
      source: sourcePicker.value,
      target: target.value,
      font: Number(font.value),
      zoom,
      fragment: active,
      marks: [...marks],
    });
    if (!restoreScroll) Object.assign(saved, { x: viewport.scrollLeft, y: viewport.scrollTop });
    try {
      localStorage.setItem(key, JSON.stringify(saved));
    } catch {}
  }
  function wake() {
    room.classList.remove("immersive");
  }
  function focus() {
    [prefs, info, menu].forEach((el) => (el.hidden = true));
    if (!room.classList.contains("full-reading")) room.classList.add("immersive");
  }
  function popup(el) {
    const opening = el.hidden;
    [prefs, info, menu].forEach((p) => (p.hidden = true));
    el.hidden = !opening;
    wake();
  }
  function stop() {
    session++;
    player.stop();
    playing = false;
    paused = false;
    play.innerHTML = icon("play") + "<span>" + t("Слушать") + "</span>";
  }
  function highlight(id, scroll = false) {
    active = id;
    room
      .querySelectorAll("[data-fragment]")
      .forEach((el) => el.classList.toggle("active", Number(el.dataset.fragment) === id));
    if (scroll && !panel.hidden)
      result.querySelector('[data-fragment="' + id + '"]')?.scrollIntoView({ block: "nearest" });
  }
  function setBox(el, [x, y, w, h]) {
    Object.assign(el.style, { left: x + "%", top: y + "%", width: w + "%", height: h + "%" });
  }
  function region(f, i, rect, text = "") {
    const el = node("span", text);
    el.className = "room-region";
    el.dataset.fragment = i;
    el.dir = "auto";
    setBox(el, rect);
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    el.setAttribute("aria-label", cleanScanText(f.original));
    stage.append(el);
    return el;
  }
  function layout() {
    if (disposed || !image || !viewport.clientWidth) return;
    stage.querySelectorAll(".room-region").forEach(el => el.remove());
    const ratio = image.naturalWidth / image.naturalHeight || 0.72;
    const other = facing.naturalWidth / facing.naturalHeight || ratio;
    side = mode === "parallel";
    room.classList.toggle("with-translation",side);
    const pair = !!companion && !side && !small();
    const columns = ratio + (pair ? other : 0);
    const stacked = side && viewport.clientWidth < 740;
    const translationWidth = side && !stacked ? clamp(viewport.clientWidth * 0.50, 350, 700) : 0;
    const pageWidth = viewport.clientWidth - translationWidth;
    const height = Math.min(viewport.clientHeight, pageWidth / columns) * zoom;
    book.classList.toggle("stacked-parallel", stacked);
    book.style.width = (stacked ? Math.max(viewport.clientWidth, height * columns) : height * columns + translationWidth) + "px";
    book.style.height = stacked ? "auto" : height + "px";
    panel.style.width = translationWidth ? translationWidth + "px" : "auto";
    stage.style.width = height * ratio + "px";
    stage.style.height = height + "px";
    facing.hidden = !pair;
    facing.style.width = pair ? height * other + "px" : "0";
    viewport.style.touchAction = zoom > 1 && !side ? "none" : "pan-y";
    panel.hidden = !side;
    for (const [i, fragment] of (reading?.fragments || []).entries()) {
      if (!cleanScanText(fragment.original) && !cleanScanText(fragment.translation)) continue;
      for (const rect of fragment.rect ? [fragment.rect] : fragment.boxes || []) region(fragment, i, rect);
    }
    if (playing || !menu.hidden) highlight(active);
    if (restoreScroll) {
      viewport.scrollTo(saved.x || 0, saved.y || 0);
      restoreScroll = false;
    }
  }
  function schedule() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(layout);
  }
  function display(data) {
    reading = data;
    result.replaceChildren();
    result.lang = data?.translation ? target.value : locale;
    result.style.fontSize = font.value + "px";
    const fragments = data?.fragments || [];
    if (data?.original !== undefined && !cleanScanText(data.original) && !cleanScanText(data.translation)) {
      result.lang = locale;
      result.textContent = t("На этой странице нет печатного текста.");
      layout();
      return;
    }
    let paragraph, last, poetry, previousType;
    if (fragments.length && fragments.every((f) => f.translation)) {
      fragments.forEach((f, i) => {
        const text = cleanScanText(f.translation);
        if (!text) return;
        const group = f.paragraph ?? i;
        if (group !== last) {
          paragraph = node("p");
          paragraph.className = "block-" + (f.type || "prose");
          if (f.type === "verse" || f.type === "song") {
            if (!poetry || previousType !== f.type) {
              poetry = node("div");
              poetry.className = "verse-group";
              result.append(poetry);
            }
            poetry.append(paragraph);
          } else {
            poetry = null;
            result.append(paragraph);
          }
          previousType = f.type;
          last = group;
        }
        const span = node("span", text);
        span.className = "passage";
        span.dir = "auto";
        span.dataset.fragment = i;
        span.tabIndex = 0;
        span.setAttribute("role", "button");
        paragraph.append(span, " ");

      });
    } else if (cleanScanText(data?.translation))
      renderWords(result, cleanScanText(data.translation), target.value, (offset) => wordMatch(offset));
    else
      result.textContent = data?.original === "" ? t("На этой странице нет печатного текста.") : t("Готовим страницу…");
    layout();
  }
  const params = () =>
    new URLSearchParams({ work: work.id, page, source: sourcePicker.value, target: target.value, literary: "1" });
  async function wordMatch(offset, fragment) {
    wordRequest?.abort();
    const ctrl = (wordRequest = new AbortController()),
      q = params();
    q.set("word", offset);
    if (fragment !== undefined) q.set("fragment", fragment);
    try {
      notice(t("Ищем слово на скане…"), 0);
      const resp = await fetch("/api/scan-translation?" + q, {
        method: "POST",
        headers: { "X-Atlas-Reader": "1" },
        signal: ctrl.signal,
      });
      const d = await resp.json();
      if (ctrl.signal.aborted) return;
      if (!resp.ok) throw Error(d.error);
      paintBoxes(stage, d);
      notice(d.boxes.length ? t("Слово выделено на скане.") : t("Точное совпадение не найдено."));
    } catch (err) {
      if (!ctrl.signal.aborted) notice(requestError(err.message));
    }
  }
  async function load(process = false, originalOnly = false) {
    const q = params(),
      k = q.toString(),
      local = !work.online && sample && sampleReading(page, target.value);
    if (local) {
      request?.abort();
      loading = false;
      if (!cache.has(k)) cache.set(k, local);
      display(cache.get(k));
      notice("");
    }
    if (cache.has(k) && !local) {
      const d = cache.get(k);
      if (!process || (originalOnly && d.fragments?.length) || (!d.legacy && d.fragments?.every((f) => f.translation))) {
        display(d);
        return d;
      }
    }
    request?.abort();
    const ctrl = (request = new AbortController());
    q.set("fragments", "1");
    if (originalOnly && !local) q.set("transcribe", "1");
    loading = process;
    if (process && !local) notice(t("Готовим страницу…"), 0);
    try {
      const url = "/api/scan-translation?" + q;
      const send = (method, suffix = "", body) =>
        fetch(url + suffix, { method, body, headers: { "X-Atlas-Reader": "1", ...(body ? {"Content-Type":"application/json"} : {}), ...(onlineApproved ? {"X-Atlas-Online":"1"} : {}) }, signal: ctrl.signal });
      let resp = await send("GET"),
        data = await resp.json();
      if (ctrl.signal.aborted) return;
      if (resp.ok && data.original !== undefined && (!local || !data.legacy)) {
        cache.set(k, data);
        display(data);
      }
      if (
        process &&
        resp.ok &&
        !local && data.original !== "" &&
        !(originalOnly ? data.fragments?.length : !data.legacy && data.fragments?.every((f) => f.translation))
      ) {
        if (work.online && !onlineApproved) {
          onlineApproved = window.confirm(t("Обработать страницы этой книги? В зависимости от языка и настроек сканы могут отправляться в OCR.space, а текст — в MyMemory. Продолжайте только для разрешённых материалов."));
          if (!onlineApproved) { notice(t("Онлайн-обработка отменена.")); return; }
        }
        const from = data.language || (sourcePicker.value === "auto" ? originalLang : sourcePicker.value);
        const to = target.value;
        const translator = work.browserTranslation && !originalOnly && await openTranslator(from, to, ctrl.signal,
          percent => notice(t("Загружаем языковой пакет…") + " " + percent + "%", 0));
        let translations;
        if (translator) {
          try {
            notice(t("Готовим страницу…"), 0);
            if (data.original === undefined) {
              const scan = await send("POST", "&transcribe=1");
              data = await scan.json();
              if (!scan.ok) throw Error(data.error);
            }
            if (data.original && data.language === from) {
              notice(t("Переводим текст…") + " Chrome", 0);
              const parts = scanParagraphs(data.original).map(p => p.replace(/\s*\n\s*/g, " "));
              translations = await translateOnDevice(translator, parts, ctrl.signal);
            }
          } finally {
            translator.destroy();
          }
        }
        ctrl.signal.throwIfAborted();
        resp = translations
          ? await send("POST", "&browser=1", JSON.stringify({original:data.original, translations}))
          : await send("POST");
        data = await resp.json();
        if (ctrl.signal.aborted) return;
      }
      if (!resp.ok) throw Error(data.error || "Страница недоступна.");
      if (local && (data.legacy || data.original === undefined)) return cache.get(k);
      if (data.original !== undefined) {
        cache.set(k, data);
        display(data);
      }
      if (process) {
        notice(data.original === "" ? t("На этой странице нет печатного текста.") : "");
      }
      return data;
    } catch (err) {
      if (local && !ctrl.signal.aborted) return cache.get(k);
      if (!ctrl.signal.aborted) {
        notice(requestError(err.message));
        if (!reading?.translation) {
          result.textContent = requestError(err.message);
          result.append(button(t("Повторить"), () => mode === "parallel" ? loadPage() : load(true)));
        }
      }
    } finally {
      if (!ctrl.signal.aborted) loading = false;
    }
  }
  async function loadPage() {
    ahead?.abort();
    const controller = ahead = new AbortController();
    const data = await load(mode === "parallel");
    if (work.online || controller.signal.aborted || mode !== "parallel" || data?.translation === undefined) return;
    for (let n = page + 1; n <= Math.min(page + 2, count); n++) {
      const q = params();
      q.set("page", n);
      if (cache.get(q.toString())?.translation !== undefined || (sample && sampleReading(n,target.value))) continue;
      try {
        const response = await fetch("/api/scan-translation?" + q, {
          method:"POST", headers:{"X-Atlas-Reader":"1"}, signal:controller.signal
        });
        if (!response.ok) return;
        const next = await response.json();
        if (controller.signal.aborted) return;
        cache.set(q.toString(), next);
      } catch { return; }
    }
  }
  function edit(index) {
    const q = params(), k = q.toString(), f = reading.fragments[index];
    const input = node("textarea");
    input.value = cleanScanText(f.translation);
    input.setAttribute("aria-label",t("Текст перевода"));
    const save = button(t("Сохранить"), async () => {
      if (!input.value.trim()) return;
      save.disabled = true;
      try {
        q.set("edit","1");
        const response = await fetch("/api/scan-translation?" + q, {method:"POST",
          headers:{"X-Atlas-Reader":"1","Content-Type":"application/json"},
          body:JSON.stringify({index,before:f.translation,text:input.value})});
        const updated = await response.json();
        if (!response.ok) throw Error(updated.error);
        const data = {...cache.get(k), fragments:updated.fragments, translation:updated.fragments.map(b => b.translation).join("\n\n")};
        ahead?.abort();
        for (const cached of cache.keys()) {
          const other = new URLSearchParams(cached);
          if (other.get("target") === q.get("target") && Number(other.get("page")) > Number(q.get("page"))) cache.delete(cached);
        }
        cache.set(k,data);
        if (!disposed && params().toString() === k) {
          stop(); display(data); menu.hidden = true;
          if (mode === "parallel") loadPage();
        }
      } catch (error) { if (!disposed) notice(requestError(error.message)); }
      finally { save.disabled = false; }
    });
    const source = node("p",cleanScanText(f.original));
    source.dir = "auto";
    source.lang = reading.language;
    menu.replaceChildren(node("strong",t("Оригинал")),source,input,save,button(t("Отмена"),() => actions(index)));
    input.focus();
  }
  function actions(index) {
    const f = reading?.fragments?.[index];
    if (!f) return;
    wake();
    menu.replaceChildren();
    menu.hidden = false;
    highlight(index);
    const text = node("p", cleanScanText(f.translation || f.original));
    text.dir = "auto";
    menu.append(text);
    menu.append(
      button(t("Слушать"), () => speak(index, index + 1)),
      button(t("Прочитать абзац"), () => {
        const fs = reading.fragments,
          group = f.paragraph ?? index;
        let start = index,
          end = index + 1;
        while (start > 0 && (fs[start - 1].paragraph ?? start - 1) === group) start--;
        while (end < fs.length && (fs[end].paragraph ?? end) === group) end++;
        speak(start, end);
      }),
      button(t("Закрыть"), () => {
        menu.hidden = true;
        layout();
      }),
    );
    if (cleanScanText(f.translation) && !reading.legacy) {
      menu.append(
        button(t("Исправить перевод"), () => edit(index)),
        ...work.online ? [] : [button(t("Найти слово"), () => {
          const words = node("p");
          words.className = "word-options";
          words.dir = "auto";
          renderWords(words, cleanScanText(f.translation), target.value, (offset) => {
            menu.hidden = true;
            wordMatch(offset, index);
          });
          menu.replaceChildren(
            words,
            button(t("Закрыть"), () => (menu.hidden = true)),
          );
        })],
      );
    }
    if (!f.translation) {
      const selectedPage = page;
      load(true).then((d) => {
        if (
          !disposed &&
          page === selectedPage &&
          !menu.hidden &&
          active === index &&
          d?.fragments?.[index]?.translation
        )
          actions(index);
      });
    }
    persist();
  }
  async function speak(start = active, end) {
    stop();
    const token = session;
    const which = mode === "original" ? "original" : "translation";
    const data =
      reading && ((end === undefined && reading[which]?.trim()) || (reading.fragments?.length && reading.fragments.every(f => f[which]?.trim())))
        ? reading
        : await load(true, which === "original");
    if (token !== session || !data) return;
    const language = which === "original" ? data.language : target.value;
    const aligned = data.fragments?.length && data.fragments.every(f => f[which]?.trim());
    if (!aligned && end !== undefined) {
      notice(t("Чтобы прослушать всю страницу, нажмите «Слушать»."));
      return;
    }
    const fragments = aligned ? data.fragments : Array.from(
      new Intl.Segmenter(language, { granularity: "sentence" }).segment(cleanScanText(data[which]) || ""),
      s => ({ [which]: s.segment }),
    );
    if (!fragments.length) {
      notice(t("На этой странице нет печатного текста."));
      return;
    }
    const first = aligned ? clamp(start, 0, fragments.length - 1) : 0;
    function* passages() {
      for (let index = first; index < Math.min(end ?? fragments.length, fragments.length); index++)
        yield { index, text: cleanScanText(fragments[index][which]) };
    }
    menu.hidden = true;
    playing = true;
    play.innerHTML = icon("pause") + "<span>" + t("Пауза") + "</span>";
    player.play(passages(), {
      language, speed: saved.rate || 1, volume: Number(find("#scan-volume").value),
      onStart: index => { if (aligned) highlight(index, true); persist(); },
      onEnd: () => { stop(); layout(); },
      onError: message => { stop(); notice(message); }
    });
  }
  function sync() {
    room
      .querySelectorAll("[data-mode]")
      .forEach((b) => b.setAttribute("aria-pressed", String(mode === b.dataset.mode)));
    const bookmark = find("#scan-bookmark");
    bookmark.setAttribute("aria-pressed", String(marks.has(page)));
    bookmark.title = marks.has(page) ? t("Удалить закладку") : t("Добавить закладку");
    bookmark.setAttribute("aria-label", bookmark.title);
    const folio = find("#scan-folio");
    const pageLabel = t("Страница ") + page + t(" из ") + count;
    folio.querySelector("span").textContent = compact.matches ? page + " / " + count : pageLabel;
    folio.setAttribute("aria-label", pageLabel + ", " + folio.title);
    find(".folio-track b").style.width = (page / count) * 100 + "%";
    find("#scan-prev").disabled = page === 1;
    find("#scan-next").disabled = page === count;
    find("#mobile-prev").disabled = page === 1;
    find("#mobile-next").disabled = page === count;
    strip.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const preview = strip.children[page - 1];
    if (preview) {
      preview.setAttribute("aria-current", "page");
      preview.lastElementChild.textContent = (marks.has(page) ? "✦ " : "") + page;
    }
    centerPreview();
    find("#scan-rate").textContent = (saved.rate || 1) + "×";
    find("#scan-zoom span").textContent = zoom === 1 ? t("Масштаб") : Math.round(zoom * 100) + "%";
  }
  function draw() {
    stop();
    request?.abort();
    wordRequest?.abort();
    loading = false;
    notice("");
    menu.hidden = true;
    stage.replaceChildren();
    result.replaceChildren();
    panel.scrollTop = 0;
    reading = null;
    side = mode === "parallel";
    panel.hidden = !side;
    image = new Image();
    image.draggable = false;
    image.alt = work.title + t(", страница ") + page;
    const feedback = find("#scan-feedback");
    feedback.hidden = false;
    feedback.querySelector("span").textContent = t("Открываем страницу…");
    feedback.querySelector("button").hidden = true;
    const current = image;
    image.onload = () => {
      if (current !== image || disposed) return;
      feedback.hidden = true;
      schedule();
    };
    image.onerror = () => {
      if (current !== image || disposed) return;
      feedback.hidden = false;
      feedback.querySelector("span").textContent = t("Не удалось загрузить скан из библиотеки.");
      feedback.querySelector("button").hidden = false;
    };
    stage.append(image);
    schedule();
    image.src = imageUrl(page);
    companion = sample && page >= 2 ? (page % 2 ? page - 1 : page + 1) : null;
    if (companion > count) companion = null;
    facing.hidden = true;
    facing.onload = schedule;
    facing.onerror = () => {
      companion = null;
      schedule();
    };
    if (companion) {
      facing.src = imageUrl(companion);
      facing.alt = t("Соседняя страница ") + companion;
      facing.style.order = companion < page ? "-1" : "1";
    } else facing.removeAttribute("src");
    sync();
    loadPage();
    wake();
  }
  function go(n) {
    if (n === page || n < 1 || n > count) return;
    page = n;
    active = 0;
    zoom = 1;
    restoreScroll = false;
    viewport.scrollTo(0, 0);
    draw();
    persist();
  }
  function turn(delta) {
    if (sample && !small() && !side && companion) {
      let dest = delta > 0 ? Math.max(page, companion) + 1 : Math.min(page, companion) - 1;
      // Blank versos between the opening plates remain individually accessible in the strip.
      if (dest >= 10 && dest < 130) {
        const blank = dest % 4 === 2 ? dest : dest % 4 === 3 ? dest - 1 : 0;
        if (blank) dest = delta > 0 ? blank + 2 : blank - 1;
      }
      if (dest >= 12 && dest <= 13) dest = 13;
      else if (dest >= 16 && dest <= 129) dest -= dest % 2;
      go(clamp(dest, 1, count));
    } else go(clamp(page + delta, 1, count));
  }
  function changeMode(value) {
    if (mode === value) {
      if (value !== "original" && !reading?.translation) load(true);
      return;
    }
    request?.abort();
    wordRequest?.abort();
    loading = false;
    stop();
    mode = value;
    menu.hidden = true;
    sync();
    layout();
    persist();
    wake();
    loadPage();
  }
  find("#scan-repeat").onclick = () => speak(active, active + 1);
  function magnify() {
    zoom = zoom === 1 ? 1.6 : zoom < 2 ? 2.25 : 1;
    layout();
    sync();
    persist();
    wake();
  }
  function showPreviews(visible) {
    strip.hidden = !visible;
    for (const toggle of [find("#scan-folio"), find("#preview-toggle")]) {
      toggle.setAttribute("aria-expanded", String(visible));
      toggle.setAttribute("aria-label", visible ? t("Скрыть миниатюры") : t("Показать миниатюры"));
      toggle.title = toggle.getAttribute("aria-label");
    }
    if (visible) centerPreview();
    sync();
  }
  function centerPreview() {
    const current = strip.children[page - 1];
    if (current && !strip.hidden) strip.scrollLeft = current.offsetLeft - strip.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  }
  function buildPreviews() {
    const items = document.createDocumentFragment();
    for (let n = 1; n <= count; n++) {
      const b = button("", () => go(n));
      const thumb = new Image();
      thumb.loading = "lazy";
      thumb.alt = "";
      thumb.src = imageUrl(n);
      b.append(thumb, node("span", (marks.has(n) ? "✦ " : "") + n));
      b.setAttribute("aria-label", t("Страница ") + n);
      items.append(b);
    }
    strip.replaceChildren(items);
  }
  room.hidden = false;
  room.classList.remove("immersive","full-reading");
  [menu, prefs, info, msg].forEach((el) => (el.hidden = true));
  find("#scan-title").textContent = work.title;
  find("#scan-author").textContent =
    work.author || work.contributors?.find((c) => c.roles?.includes("Author"))?.name || "";
  find("#scan-title").title = work.title;
  find("#scan-author").title = find("#scan-author").textContent;
  info.querySelector("div").innerHTML = details;
  const detailsToggle = find("#book-details-toggle");
  detailsToggle.setAttribute("aria-expanded", "false");
  const observerInfo = new MutationObserver(() => detailsToggle.setAttribute("aria-expanded", String(!info.hidden)));
  observerInfo.observe(info, {attributes:true, attributeFilter:["hidden"]});
  detailsToggle.onclick = () => popup(info);
  find("#details-close").onclick = () => { info.hidden = true; detailsToggle.focus(); };
  event(compact, "change", sync);
  buildPreviews();
  showPreviews(!small() && innerHeight > 480);
  const bookLanguages = (work.languages || []).filter(code => sourceLanguages.includes(code));
  const selectable = work.online && bookLanguages.length !== 1;
  find("#source-setting").hidden = true;
  const sources = selectable ? (bookLanguages.length ? bookLanguages : sourceLanguages) : ["auto"];
  choices(sourcePicker, sources, sources.includes(saved.source) ? saved.source : originalLang);
  choices(target, targetLanguages, targetLanguages.includes(saved.target) ? saved.target : (originalLang !== locale ? locale : locale === "ru" ? "en" : "ru"));
  find("#scan-volume").value = saved.volume ?? 1;
  find("#scan-volume").oninput = () => { saved.volume = Number(find("#scan-volume").value); if (player.audio) player.audio.volume = saved.volume; persist(); };
  font.value = saved.font || 24;
  event(room, "click", (ev) => {
    const m = ev.target.closest("[data-mode]");
    if (m) changeMode(m.dataset.mode);
    const frag = ev.target.closest("[data-fragment]");
    if (frag && !held) actions(Number(frag.dataset.fragment));
    if (
      !ev.composedPath().some((el) => el.matches?.(".room-popup,#book-details-toggle,#scan-settings,#scan-folio,[data-fragment]"))
    )
      [prefs, info, menu].forEach((el) => (el.hidden = true));
  });
  find("#scan-close").href = document.querySelector("#catalog-link")?.getAttribute("href") || "#catalog";
  find("#scan-close").onclick = ev => {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    dismiss();
  };
  function fullReading(enabled) {
    room.classList.toggle("full-reading", enabled);
    const toggle = find("#scan-focus");
    const label = enabled ? t("Выйти из полного экрана") : t("На весь экран");
    toggle.title = label;
    toggle.setAttribute("aria-label",label);
    toggle.querySelector("span").textContent = label;
    wake();
    schedule();
  }
  fullReading(false);
  find("#scan-focus").onclick = async () => {
    if (document.fullscreenElement === room) { await document.exitFullscreen(); return; }
    if (room.classList.contains("full-reading")) { fullReading(false); return; }
    try { await room.requestFullscreen?.(); } catch { /* Use the viewport on browsers without fullscreen. */ }
    if (!disposed) fullReading(true);
  };
  find("#scan-settings").onclick = () => popup(prefs);
  find("#preview-toggle").onclick = find("#scan-folio").onclick = () => showPreviews(strip.hidden);
  find("#scan-bookmark").onclick = () => {
    if (marks.has(page)) marks.delete(page);
    else marks.add(page);
    sync();
    persist();
    notice(marks.has(page) ? t("Закладка сохранена") : t("Закладка удалена"));
  };
  find("#mobile-prev").onclick = find("#scan-prev").onclick = () => turn(-1);
  find("#mobile-next").onclick = find("#scan-next").onclick = () => turn(1);
  find("#scan-zoom").onclick = magnify;
  find("#scan-feedback button").onclick = draw;
  play.onclick = () => {
    if (!playing) {
      speak();
      return;
    }
    paused = !paused;
    if (paused) player.pause();
    else player.resume();
    play.innerHTML = icon(paused ? "play" : "pause") + "<span>" + (paused ? t("Продолжить") : t("Пауза")) + "</span>";
  };
  find("#scan-rate").onclick = () => {
    const rates = [0.75, 1, 1.25, 1.5, 2];
    saved.rate = rates[(rates.indexOf(saved.rate || 1) + 1) % rates.length];
    const restart = playing;
    stop();
    if (restart) speak(active);
    sync();
    persist();
  };
  sourcePicker.onchange = target.onchange = () => {
    stop();
    request?.abort();
    wordRequest?.abort();
    menu.hidden = true;
    active = 0;
    display(null);
    persist();
    loadPage();
  };
  font.oninput = () => {
    result.style.fontSize = font.value + "px";
    layout();
    persist();
  };
  event(document, "fullscreenchange", () => fullReading(document.fullscreenElement === room));
  event(window, "keydown", (ev) => {
    if (ev.key === "Escape") {
      if (room.classList.contains("full-reading")) {
        if (!document.fullscreenElement) fullReading(false);
        return;
      }
      if (![prefs, info, menu].every((el) => el.hidden)) {
        [prefs, info, menu].forEach((el) => (el.hidden = true));
        wake();
      } else if (room.classList.contains("immersive")) wake();
      else dismiss();
      return;
    }
    wake();
    if (ev.target.closest("input,select,textarea")) return;
    if (["ArrowLeft", "ArrowRight"].includes(ev.key)) {
      ev.preventDefault();
      turn(ev.key === "ArrowRight" ? 1 : -1);
    }
    if (["Enter", " "].includes(ev.key) && ev.target.dataset.fragment !== undefined) {
      ev.preventDefault();
      actions(Number(ev.target.dataset.fragment));
    }
  });
  event(room, "pointermove", (ev) => {
    if (ev.pointerType === "mouse" && !gesture) wake();
  });
  event(room, "focusin", wake);
  event(room, "pointerdown", (ev) => {
    if (ev.target.closest("button,select,input,summary")) wake();
  });
  event(field, "pointerdown", (ev) => {
    if (ev.target.closest("button,aside") || ev.button !== 0) return;
    held = false;
    gesture = { x: ev.clientX, y: ev.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    const frag = ev.target.closest("[data-fragment]");
    if (frag)
      holdTimer = setTimeout(() => {
        held = true;
        actions(+frag.dataset.fragment);
      }, 550);
  });
  event(window, "pointermove", (ev) => {
    if (!gesture) return;
    const dx = ev.clientX - gesture.x,
      dy = ev.clientY - gesture.y;
    if (Math.abs(dx) + Math.abs(dy) > 10) clearTimeout(holdTimer);
    if (zoom > 1) viewport.scrollTo(gesture.left - dx, gesture.top - dy);
  });
  event(window, "pointercancel", () => {
    gesture = null;
    clearTimeout(holdTimer);
  });
  event(window, "pointerup", (ev) => {
    if (!gesture) return;
    clearTimeout(holdTimer);
    const dx = ev.clientX - gesture.x,
      dy = ev.clientY - gesture.y;
    gesture = null;
    if (held) {
      setTimeout(() => (held = false), 0);
      return;
    }
    if (zoom === 1 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      turn(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) > 14 || ev.target.closest("[data-fragment],button,aside")) return;
    const now = performance.now();
    clearTimeout(tapTimer);
    if (now - lastTap < 300) {
      lastTap = 0;
      magnify();
      return;
    }
    lastTap = now;
    const box = field.getBoundingClientRect(),
      fraction = (ev.clientX - box.left) / box.width;
    const at = stage.getBoundingClientRect(),
      px = ((ev.clientX - at.left) / at.width) * 100,
      py = ((ev.clientY - at.top) / at.height) * 100;
    const unindexed = ev.target === image && mode === "original" && !reading?.fragments && !loading;
    tapTimer = setTimeout(async () => {
      if (zoom === 1 && (fraction < 0.13 || fraction > 0.87)) {
        turn(fraction < 0.13 ? -1 : 1);
        return;
      }
      if (unindexed) {
        const sourcePage = page,
          data = await load(true);
        if (disposed || page !== sourcePage) return;
        const id = data?.fragments?.findIndex((f) =>
          (f.rect ? [f.rect] : f.boxes || []).some(
            ([x, y, w, h]) => px >= x && px <= x + w && py >= y && py <= y + h,
          ),
        );
        if (id >= 0) {
          actions(id);
          return;
        }
      }
      if (room.classList.contains("immersive")) wake();
      else focus();
    }, 300);
  });
  const observer = new ResizeObserver(schedule);
  observer.observe(viewport);
  event(window, "pagehide", persist);
  draw();
  return () => {
    persist();
    disposed = true;
    ahead?.abort();
    if (document.fullscreenElement === room) document.exitFullscreen().catch(() => {});
    stop();
    request?.abort();
    wordRequest?.abort();
    listeners.abort();
    observer.disconnect();
    observerInfo.disconnect();
    [tapTimer, holdTimer, noticeTimer].forEach(clearTimeout);
    cancelAnimationFrame(raf);
    room.hidden = true;
    stage.replaceChildren();
    facing.onload = facing.onerror = null;
  };
}
