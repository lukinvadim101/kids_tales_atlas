import { myMemory } from "./my-memory.js";

const entities = { amp:"&", lt:"<", gt:">", quot:'"', apos:"'", nbsp:" ", mdash:"—", ndash:"–", hellip:"…" };

export function cleanOutput(value) {
  return value.replace(/<br\s*\/?\s*>/gi, "\n").replace(/<\/?(?:b|i|em|strong|p)>/gi, "")
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, key) => {
      if (!key.startsWith("#")) return Object.hasOwn(entities, key) ? entities[key] : match;
      const n = /^#x/i.test(key) ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return n >= 32 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
    })
    .replace(/[\u00ad\u200b\ufeff]/g, "").replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n")
    .replace(/ +([.,;:!?…])/g, "$1").replace(/([¿¡]) +/g, "$1").trim();
}

export function forTranslation(text) {
  return text.replace(/\r\n?/g, "\n")
    .replace(/[\u200b\ufeff]/g, "").replace(/[^\S\n]+/gu, " ").replace(/ *\n */g, "\n")
    .replace(/, +\.$/gm, ",").replace(/\u00ad\n?/g, "").replace(/(\p{L}{2,})[-‐]\n(?=\p{Ll})/gu, "$1")
    .replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])\n(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, "$1")
    .replace(/([^\n])\n(?=[^\n])/g, "$1 ").replace(/\n{3,}/g, "\n\n")
    .replace(/ +([.,;:!?…])/g, "$1").replace(/([¿¡«“]) +/g, "$1")
    .replace(/ +([»”])/g, "$1").trim();
}

// Start on the reader's click, before OCR can outlast Chrome's user activation.
export async function openTranslator(from, to, signal, onDownload) {
  signal.throwIfAborted();
  if (!from || !to || from === to || !globalThis.Translator) return null;
  const pair = { sourceLanguage:from, targetLanguage:to };
  try {
    const state = await Translator.availability(pair);
    signal.throwIfAborted();
    if (state === "unavailable") return null;
    // Automatic headings should only use packs already available to the site.
    if (state !== "available" && !onDownload) return null;
    return await Translator.create({
      ...pair, signal,
      monitor(monitor) {
        monitor.addEventListener("downloadprogress", event => {
          if (!signal.aborted) onDownload?.(Math.round(event.loaded * 100));
        });
      },
    });
  } catch {
    signal.throwIfAborted();
    return null;
  }
}

export async function translateOnDevice(translator, paragraphs, signal) {
  if (!translator) return null;
  const results = [];
  try {
    for (const paragraph of paragraphs) {
      signal.throwIfAborted();
      const translated = await translator.translate(paragraph, {signal});
      signal.throwIfAborted();
      if (typeof translated !== "string" || !translated.trim()) return null;
      results.push(translated.trim());
    }
    return results;
  } catch {
    // A page turn or cancellation must never trigger a network fallback.
    signal.throwIfAborted();
    return null;
  }
}

export async function translateOnline(text, from, to, signal, translator, onProvider) {
  async function request(_, url) {
    const response = await fetch(url, { signal, credentials:"omit", redirect:"error" });
    if (response.status === 429) throw Error("MyMemory — лимит перевода исчерпан.");
    if (!response.ok) throw Error("Сервис недоступен. Повторите попытку.");
    return response.json();
  }
  const input = forTranslation(text);
  if (!input || from === to) return input;
  const parts = input.split("\n\n");
  const session = translator === undefined ? await openTranslator(from, to, signal) : translator;
  let device;
  try {
    if (session) onProvider?.("Chrome");
    device = await translateOnDevice(session, parts, signal);
  } finally {
    if (translator === undefined) session?.destroy();
  }
  signal.throwIfAborted();
  if (device) return device.join("\n\n");
  onProvider?.("MyMemory");
  const paragraphs = [];
  for (const paragraph of parts) {
    const result = await myMemory(paragraph, from, to, request);
    const cleaned = cleanOutput(result);
    if (!cleaned) throw Error("MyMemory не вернул перевод. Проверьте языковую пару.");
    paragraphs.push(cleaned);
  }
  return paragraphs.join("\n\n");
}
