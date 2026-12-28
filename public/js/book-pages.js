// All offsets are UTF-16 indices in the normalized text, the unit used by Web Speech.
export function normalizeText(source) {
  return String(source ?? "").normalize("NFC")
    .replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000e-\u001f\u007f\u00ad]/g, "")
    .replace(/[\t ]+/g, " ").replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}

function segmenter(language, granularity) {
  if (typeof Intl.Segmenter !== "function") return null;
  try { return new Intl.Segmenter(language, { granularity }); }
  catch { return new Intl.Segmenter(undefined, { granularity }); }
}

function wordRanges(text, segmenter) {
  if (segmenter) return Array.from(segmenter.segment(text))
    .filter(s => s.isWordLike).map(s => [s.index, s.index + s.segment.length]);
  return Array.from(text.matchAll(/\S+/gu), m => [m.index, m.index + m[0].length]);
}

export function paginate(source, { language, age = "", illustrated = false, manualBreaks = [] } = {}) {
  const text = normalizeText(source);
  const bySentence = segmenter(language, "sentence"), byWord = segmenter(language, "word");
  const pages = [], sentences = [];
  // Manual offsets refer to normalized text. An in-word break moves to the end of the word.
  const breaks = new Set([0, text.length]);
  for (let index of manualBreaks) {
    if (!Number.isInteger(index) || index <= 0 || index >= text.length) continue;
    while (index < text.length && /[\p{L}\p{N}\p{M}]/u.test(text[index - 1]) && /[\p{L}\p{N}\p{M}]/u.test(text[index])) index++;
    breaks.add(index);
  }
  for (const m of text.matchAll(/\f/g)) breaks.add(m.index + 1);
  const boundaries = [...breaks].sort((a, b) => a - b);
  let paragraph = 0;
  const ideal = /child|juvenile|early|\b[3-8]\b/i.test(age) ? 155 : 205;
  for (let b = 0; b < boundaries.length - 1; b++) {
    let page;
    const section = text.slice(boundaries[b], boundaries[b + 1]);
    for (const match of section.matchAll(/[^\n\f]+(?:\n(?!\n)[^\n\f]+)*/g)) {
      const body = match[0], base = boundaries[b] + match.index;
      const pieces = bySentence ? Array.from(bySentence.segment(body)) : [{ segment: body, index: 0 }];
      const paragraphParts = [];
      for (const piece of pieces) {
        const words = wordRanges(piece.segment, byWord);
        // Very long sentences (and browsers without a sentence segmenter) can span pages.
        const total = Math.max(1, Math.ceil(words.length / ideal));
        const partSize = Math.ceil(words.length / total);
        for (let part = 0; part < total; part++) {
          const subset = words.slice(part * partSize, (part + 1) * partSize);
          const begin = part === 0 ? 0 : subset[0][0];
          const end = words[(part + 1) * partSize]?.[0] || piece.segment.length;
          const start = base + piece.index + begin;
          paragraphParts.push({ id: sentences.length + paragraphParts.length, paragraph,
            start, end: base + piece.index + end, text: piece.segment.slice(begin, end),
            words: subset.map(([a, z]) => [a - begin, z - begin]), mode: bySentence ? "sentence" : "paragraph" });
        }
      }
      const count = paragraphParts.reduce((n, s) => n + s.words.length, 0);
      // Keep shorter paragraphs together. Denser syntax and an illustration leave more white space.
      const target = Math.max(125, ideal - (count / pieces.length > 28 ? 20 : 0) - (illustrated && !pages.length ? 20 : 0));
      if (page && page.words >= target * .7 && count <= target && page.words + count > target * 1.18) page = null;
      for (const s of paragraphParts) {
        if (!page || page.words + s.words.length > 250 || (page.words >= target * .65 && page.words + s.words.length > target * 1.18)) {
          page = { index: pages.length, first: s.id, words: 0, sentences: [] };
          pages.push(page);
        }
        s.page = page.index;
        page.sentences.push(s);
        page.words += s.words.length;
        sentences.push(s);
      }
      paragraph++;
    }
  }
  return { text, pages, sentences, language, wordCount: pages.reduce((n, p) => n + p.words, 0) };
}

// Split at lexical boundaries for engines with a maximum utterance or synthesis length.
export function speechChunks(sentence, maxLength = 205) {
  const chunks = [];
  let start = 0;
  for (const [begin, end] of sentence.words) {
    if (end - start > maxLength && begin > start) {
      chunks.push({ start, text: sentence.text.slice(start, begin) });
      start = begin;
    }
  }
  if (start < sentence.text.length) chunks.push({ start, text: sentence.text.slice(start) });
  return chunks;
}
