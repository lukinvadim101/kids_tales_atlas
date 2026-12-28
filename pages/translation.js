import { $, lang } from "./ui.js";
import { locale, t, requestError } from "./catalog-language.js";
import { sourceLanguages, targetLanguages } from "./scan-page.js";
import { myMemory } from "./my-memory.js";
import { recognize } from "./ocr.js";

const toggle = $(".viewer-translate"), panel = $("#page-translation");
const source = $("#page-source"), target = $("#page-target");
const button = $(".process-page"), status = $(".process-status");
const note = $(".processing-note"), original = $(".transcribed textarea");
const output = $(".translated p");
const readings = new Map();
let image, job;

function cancel() {
  job?.abort();
  job = null;
}

function selected() {
  return image + "|" + source.value;
}

function render() {
  const record = readings.get(selected());
  const text = record?.text || "";
  const translated = record?.translations.get(target.value);
  original.value = text;
  original.readOnly = !!job;
  $(".transcribed").hidden = !record;
  $(".translated").hidden = !translated;
  output.textContent = translated || "";
  source.disabled = target.disabled = !!job;

  const recognizePage = !text.trim();
  const translate = !!target.value;
  button.hidden = !job && !recognizePage && (!translate || !!translated);
  button.disabled = !image;
  button.textContent = job ? t("Отмена") : !recognizePage ? t("Перевести текст")
    : translate ? t("Распознать и перевести") : t("Распознать страницу");
  note.hidden = button.hidden || !!job;
  note.textContent = [
    recognizePage && t("С вашего согласия wsrv.nl загрузит и сохранит копию этой страницы. Браузер распознает текст на устройстве."),
    translate && t("Текст будет отправлен в MyMemory для перевода."),
    t("Продолжайте только с разрешения на передачу материала."),
  ].filter(Boolean).join(" ");
}

function reset() {
  cancel();
  status.textContent = "";
  panel.scrollTop = 0;
  render();
}

function options() {
  const previous = target.options.length ? target.value : null;
  const targets = targetLanguages.filter(code => code !== source.value);
  target.replaceChildren(...targets.map(code => new Option(lang(code), code)), new Option(t("Только распознавание"), ""));
  target.value = previous === "" || targets.includes(previous) ? previous : targets.includes(locale) ? locale : targets[0];
}

export function prepareTranslation(book) {
  const languages = book.languages.filter(code => sourceLanguages.includes(code));
  const choices = [...new Set([...languages, ...sourceLanguages])];
  source.replaceChildren(...choices.map(code => new Option(lang(code), code)));
  target.replaceChildren();
  options();
}

export function translationPage(url) {
  image = url;
  toggle.disabled = !url;
  reset();
}

export function hideTranslation() {
  panel.hidden = true;
  toggle.setAttribute("aria-expanded", "false");
  reset();
}

toggle.onclick = () => {
  if (!panel.hidden) return hideTranslation();
  panel.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  reset();
};
$(".translation-close").onclick = () => { hideTranslation(); toggle.focus(); };
source.onchange = () => { options(); reset(); };
target.onchange = reset;
original.oninput = () => {
  const record = readings.get(selected());
  record.text = original.value;
  record.translations.clear();
  status.textContent = "";
  render();
};

async function translate(text, from, to, signal) {
  // OCR uses single newlines for wrapped lines. Retain paragraph boundaries.
  return myMemory(text.replace(/([^\n])\n(?=[^\n])/g, "$1 "), from, to, async (_, url) => {
    const response = await fetch(url, { signal, credentials:"omit", redirect:"error" });
    if (response.status === 429) throw Error("MyMemory — лимит перевода исчерпан.");
    if (!response.ok) throw Error("Сервис недоступен. Повторите попытку.");
    return response.json();
  });
}

// This click is the only place that initiates processing. Never prefetch other scans.
button.onclick = async () => {
  if (job) return reset();
  if (!image) return;
  const current = job = new AbortController();
  const signal = AbortSignal.any([current.signal, AbortSignal.timeout(120000)]);
  const key = selected(), from = source.value, to = target.value;
  let record = readings.get(key);
  render();
  try {
    if (!record?.text.trim()) {
      status.textContent = t("Загружаем скан…");
      const text = await recognize(image, from, signal, percent => {
        status.textContent = t("Распознаём текст…") + " " + percent + "%";
      });
      signal.throwIfAborted();
      record = { text, translations: new Map() };
      if (readings.size >= 50) readings.delete(readings.keys().next().value);
      readings.set(key, record);
      render();
    }
    if (!record.text) {
      status.textContent = t("На этой странице нет печатного текста.");
      return;
    }
    if (to && !record.translations.has(to)) {
      status.textContent = t("Переводим текст…");
      const value = await translate(record.text, from, to, signal);
      signal.throwIfAborted();
      record.translations.set(to, value);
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
};
