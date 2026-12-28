const encoder = new TextEncoder();
// MyMemory limits each query to 500 UTF-8 bytes. Prefer word boundaries.
export function chunks(text) {
  const parts = [];
  let part = "";
  for (const word of text.split(/(\s+)/u)) {
    if (encoder.encode(part + word).length > 500) {
      if (part.trim()) parts.push(part.trim());
      part = "";
    }
    for (const char of word) {
      if (encoder.encode(part + char).length > 500) {
        parts.push(part);
        part = "";
      }
      part += char;
    }
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

export async function myMemory(text, source, target, request, fallback) {
  if (source === target || !text.trim()) return text;
  const results = [];
  for (const q of chunks(text)) {
    const url = new URL("https://api.mymemory.translated.net/get");
    url.search = new URLSearchParams({q,langpair:source + "|" + target});
    const data = await request("MyMemory",url);
    const value = data.responseData?.translatedText;
    if (data.quotaFinished || Number(data.responseStatus) === 429)
      throw Error("MyMemory — лимит перевода исчерпан.");
    if (fallback && [400, 403].includes(Number(data.responseStatus)) && /language|langpair|pair/i.test(data.responseDetails || value))
      return fallback();
    if (Number(data.responseStatus) !== 200 || typeof value !== "string" || !value.trim())
      throw Error("MyMemory не вернул перевод. Проверьте языковую пару.");
    results.push(value.trim());
  }
  return results.join(" ");
}
