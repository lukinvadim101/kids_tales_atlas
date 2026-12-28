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

export async function translateOnline(text, from, to, signal) {
  async function request(_, url) {
    const response = await fetch(url, { signal, credentials:"omit", redirect:"error" });
    if (response.status === 429) throw Error("MyMemory — лимит перевода исчерпан.");
    if (!response.ok) throw Error("Сервис недоступен. Повторите попытку.");
    return response.json();
  }
  const paragraphs = [];
  for (const paragraph of forTranslation(text).split("\n\n")) {
    const result = await myMemory(paragraph, from, to, request);
    const cleaned = cleanOutput(result);
    if (!cleaned) throw Error("MyMemory не вернул перевод. Проверьте языковую пару.");
    paragraphs.push(cleaned);
  }
  return paragraphs.join("\n\n");
}
