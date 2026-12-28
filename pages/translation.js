import { $, lang } from "./ui.js";
import { locale, t, requestError } from "./catalog-language.js";
import { sourceLanguages, targetLanguages } from "./scan-page.js";
import { storageKey, readStored } from "./storage.js";
import { recognize } from "./ocr.js";
import { translateOnline } from "./text.js";
import { reviewedReading } from "./editions.js";
import { showHeading } from "./book.js";
import { reader } from "./speech.js";

const toggle = $(".viewer-translate"), panel = $("#page-translation");
const source = $("#page-source"), target = $("#page-target"), shortcut = $("#quick-target");
const button = $(".process-page"), status = $(".process-status");
const original = $(".transcribed textarea"), output = $(".translated p");
const listen = $(".read-translation"), speech = reader(listen, status);
let book, image, job, timer;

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
  return image + "|" + source.value;
}

function render() {
  const record = readings.get(selected());
  const text = record?.text || "";
  const translated = record?.translations[target.value];
  if (original.value !== text) original.value = text;
  original.readOnly = !!job;
  original.lang = source.value;
  $(".transcribed").hidden = !record;
  $(".transcribed span").hidden = !target.value && !!text.trim();
  $(".translation-tools").hidden = target.value ? !translated : !text.trim();
  if (!$(".translation-tools").hidden) speech.setLanguage(target.value || source.value);
  $(".translation-tools h3").textContent = target.value ? t("Перевод") : t("Распознанный текст");
  $(".translated").hidden = !translated;
  output.lang = target.value;
  output.textContent = translated || "";
  shortcut.hidden = !panel.hidden;
  shortcut.value = target.value;
  toggle.querySelector("span").textContent = target.value ? t("Перевести") : t("Распознать страницу");
  button.hidden = !job && !!text.trim() && (!target.value || !!translated);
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
  const targets = targetLanguages.filter(code => code !== source.value);
  target.replaceChildren(...targets.map(code => new Option(lang(code), code)), new Option(t("Только распознавание"), ""));
  target.value = previous === "" || targets.includes(previous) ? previous : targets.includes(locale) ? locale : targets[0];
  shortcut.replaceChildren(...[...target.options].map(o => new Option(o.value.toUpperCase() || "OCR", o.value)));
}

export function prepareTranslation(entry) {
  book = entry;
  const languages = book.languages.filter(code => sourceLanguages.includes(code));
  const choices = [...new Set([...languages, ...sourceLanguages])];
  source.replaceChildren(...choices.map(code => new Option(lang(code), code)));
  target.replaceChildren();
  options();
  showHeading(book, locale);
}

export function translationPage(url, loaded = true) {
  image = url;
  toggle.disabled = !url;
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
  showHeading(book, target.value || locale);
  processPage();
}

toggle.onclick = () => {
  if (!panel.hidden) return hideTranslation();
  panel.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  start();
};
$(".translation-close").onclick = () => { hideTranslation(); toggle.focus(); };
source.onchange = () => { options(); start(); };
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
  const key = selected(), from = source.value, to = target.value;
  let record = readings.get(key);
  if (record?.text.trim() && (!to || record.translations[to])) return;
  const current = job = new AbortController();
  const signal = AbortSignal.any([current.signal, AbortSignal.timeout(120000)]);
  const reviewed = reviewedReading(image, from);
  render();
  try {
    if (!record?.text.trim()) {
      status.textContent = t("Загружаем скан…");
      const text = reviewed?.[from] ?? await recognize(image, from, signal, percent => {
        status.textContent = t("Распознаём текст…") + " " + percent + "%";
      });
      signal.throwIfAborted();
      record = { text, translations:{} };
      save(key, record);
      render();
    }
    if (!record.text) {
      status.textContent = t("На этой странице нет печатного текста.");
      return;
    }
    if (to) {
      status.textContent = t("Переводим текст…");
      const corrected = reviewed?.[from] === record.text ? reviewed[to] : null;
      const value = corrected || await translateOnline(record.text, from, to, signal);
      signal.throwIfAborted();
      record.translations[to] = value;
      save(key, record);
    }
    status.textContent = "";
  } catch (error) {
    if (!current.signal.aborted) status.textContent = signal.aborted
      ? t("Сервис недоступен. Повторите попытку.") : requestError(error.message);
  } finally {
    if (job === current) {
      job = null;
      render();
    }
  }
}
