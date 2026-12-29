import { $, lang } from "./ui.js";
import { locale, t, requestError } from "./catalog-language.js";
import { sourceLanguages, targetLanguages } from "./scan-page.js";
import { storageKey, readStored } from "./storage.js";
import { openTranslator, translateOnline } from "./text.js";
import { reviewedReading } from "./editions.js";
import { showHeading } from "./book.js";
import { reader } from "./viewer-speech.js";

const toggle = $(".viewer-translate"), panel = $("#page-translation");
const target = $("#page-target"), shortcut = $("#quick-target");
const button = $(".process-page"), status = $(".process-status");
const original = $(".transcribed textarea"), output = $(".translated p");
const listen = $(".read-translation"), speech = reader(listen, status);
let source = "";
let book, image, job, timer, pageText, digital;

const saved = readStored("readings.v1");
const readings = new Map(Array.isArray(saved) ? saved.filter(item =>
  Array.isArray(item) && typeof item[0] === "string" && typeof item[1]?.text === "string" &&
  item[1].translations && typeof item[1].translations === "object"
).slice(-50) : []);

function store(key, value) {
  try { localStorage.setItem(storageKey(key), JSON.stringify(value)); } catch { /* Tab cache still works. */ }
}

function save(key, record) {
  readings.delete(key);
  readings.set(key, record);
  if (readings.size > 50) readings.delete(readings.keys().next().value);
  store("readings.v1", [...readings]);
}

function selected() {
  // Keep old OCR separate from edits made against a newly reviewed scan.
  const reviewed = source === "ja" && reviewedReading(image, source);
  return image + "|" + source + (reviewed ? "|reviewed" : "");
}

function currentReading() {
  return readings.get(selected()) || (pageText != null ? { text:pageText, translations:{} } : null);
}

function render() {
  const record = currentReading();
  const text = record?.text || "";
  const translated = record?.translations[target.value];
  if (original.value !== text) original.value = text;
  original.readOnly = !!job;
  original.lang = source;
  $(".transcribed").hidden = !record;
  $(".transcribed span").hidden = !target.value && !!text.trim();
  $(".translation-tools").hidden = target.value ? !translated : !text.trim();
  if (!$(".translation-tools").hidden) speech.setLanguage(target.value || source);
  $(".translation-tools h3").textContent = target.value ? t("Перевод") : t(digital ? "Оригинал" : "Распознанный текст");
  $(".translated").hidden = !translated;
  output.lang = target.value;
  output.textContent = translated || "";
  shortcut.hidden = !panel.hidden;
  shortcut.value = target.value;
  toggle.querySelector("span").textContent = target.value ? t("Перевести") : t(digital ? "Оригинал" : "Распознать страницу");
  button.hidden = !job && ((!!text.trim() && (!target.value || !!translated)) || (digital && !text.trim()));
  button.disabled = !image;
  button.textContent = job ? t("Отмена") : text.trim() ? t("Перевести текст")
    : target.value ? t("Распознать и перевести") : t("Распознать страницу");
}

function reset() {
  clearTimeout(timer);
  speech.stop();
  job?.abort();
  job = null;
  status.textContent = "";
  panel.scrollTop = 0;
  render();
}

function options() {
  const previous = target.options.length ? target.value : readStored("translationTarget");
  const targets = targetLanguages.filter(code => code !== source.split("-")[0]);
  target.replaceChildren(...targets.map(code => new Option(lang(code), code)), new Option(t(digital ? "Оригинал" : "Только распознавание"), ""));
  target.value = previous === "" || targets.includes(previous) ? previous : targets.includes(locale) ? locale : targets[0];
  shortcut.replaceChildren(...[...target.options].map(o => new Option(o.value.toUpperCase() || (digital ? "—" : "OCR"), o.value)));
}

export function prepareTranslation(entry) {
  book = entry;
  digital = !!entry.h5p || entry.source_id === "bloom";
  const languages = book.languages.filter(code => sourceLanguages.includes(code));
  source = digital ? book.languages[0] : languages[0] || book.languages[0];
  const label = t(digital ? "Перевод" : "Распознавание и перевод");
  toggle.title = $(".translation-head h2").textContent = label;
  for (const element of [toggle, panel]) element.setAttribute("aria-label", label);
  $(".transcribed span").textContent = t(digital ? "Оригинал" : "Распознанный текст");
  original.setAttribute("aria-label", $(".transcribed span").textContent);
  target.replaceChildren();
  options();
  showHeading(book, digital ? null : locale);
  render();
}

export function translationPage(url, loaded = true, text = null) {
  pageText = text;
  image = url;
  toggle.disabled = !url || text === "";
  reset();
  // Skip pages passed through quickly. Only the visible page in translation mode runs.
  if (url && loaded && !panel.hidden) timer = setTimeout(processPage, 350);
}

export function hideTranslation() {
  panel.hidden = true;
  toggle.setAttribute("aria-expanded", "false");
  reset();
}

function start() {
  reset();
  showHeading(book, target.value || (digital ? null : locale));
  processPage();
}

toggle.onclick = () => {
  if (!panel.hidden) return hideTranslation();
  panel.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  start();
};
$(".translation-close").onclick = () => { hideTranslation(); toggle.focus(); };
shortcut.onchange = () => {
  target.value = shortcut.value;
  store("translationTarget", target.value);
  render();
};
target.onchange = () => { store("translationTarget", target.value); start(); };
listen.onclick = () => speech.play(target.value ? output.textContent : original.value.trim());
original.oninput = () => {
  clearTimeout(timer);
  speech.stop();
  save(selected(), { text:original.value, translations:{} });
  status.textContent = "";
  render();
};
button.onclick = () => { if (job) reset(); else processPage(); };

async function processPage() {
  clearTimeout(timer);
  if (!image || panel.hidden || job) return;
  const key = selected(), from = source, to = target.value;
  let record = currentReading();
  if (record?.text.trim() && (!to || record.translations[to])) return;
  const current = job = new AbortController();
  const signal = AbortSignal.any([current.signal, AbortSignal.timeout(120000)]);
  const reviewed = reviewedReading(image, from);
  let translator, provider = "";
  render();
  try {
    const corrected = reviewed && (!record?.text.trim() || reviewed[from] === record.text) ? reviewed[to] : null;
    if (to && !corrected) {
      status.textContent = t("Переводим текст…");
      translator = await openTranslator(from, to, signal, percent => {
        status.textContent = t("Загружаем языковой пакет…") + " " + percent + "%";
      });
      signal.throwIfAborted();
    }
    if (!digital && !record?.text.trim()) {
      status.textContent = t("Загружаем скан…");
      const text = reviewed?.[from] ?? await (await import("./ocr.js")).recognize(image, from, signal, percent => {
        status.textContent = t("Распознаём текст…") + " " + percent + "%";
      });
      signal.throwIfAborted();
      record = { text, translations:{} };
      save(key, record);
      render();
    }
    if (!record?.text.trim()) {
      status.textContent = t("На этой странице нет печатного текста.");
      return;
    }
    if (to) {
      status.textContent = t("Переводим текст…");
      const value = corrected || await translateOnline(record.text, from, to, signal, translator, name => {
        provider = name;
        status.textContent = t("Переводим текст…") + " " + name;
      });
      signal.throwIfAborted();
      record.translations[to] = value;
      save(key, record);
    }
    status.textContent = provider;
  } catch (error) {
    if (!current.signal.aborted) status.textContent = signal.aborted
      ? t("Сервис недоступен. Повторите попытку.") : (provider === "MyMemory" ? t("Перевод на устройстве недоступен.") + " " : "") + requestError(error.message);
  } finally {
    translator?.destroy();
    if (job === current) {
      job = null;
      render();
    }
  }
}
