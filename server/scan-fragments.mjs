const fold = (value) =>
  value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");

export function sourceFragments(row) {
  const fragments = [];
  const segmenter = new Intl.Segmenter(row.language === "und" ? undefined : row.language, {
    granularity: "sentence",
  });
  row.original.split(/\n\s*\n/).forEach((paragraph, group) => {
    for (const { segment } of segmenter.segment(paragraph)) {
      if (segment.trim()) fragments.push({ original: segment.trim(), paragraph: group });
    }
  });
  return alignFragments(fragments, row.layout);
}

export function alignFragments(fragments, layout) {
  if (!layout?.words?.length) return fragments;
  const words = layout.words.map((w) => ({ ...w, folded: fold(w.text) })).filter((w) => w.folded);
  let cursor = 0;
  for (const fragment of fragments) {
    const wanted = fold(fragment.original);
    for (let start = cursor; start < words.length; start++) {
      let joined = "",
        end = start;
      while (end < words.length && joined.length < wanted.length && wanted.startsWith(joined))
        joined += words[end++].folded;
      if (joined !== wanted || end === start) continue;
      const lines = [];
      for (const {
        box: [x, y, w, h],
      } of words.slice(start, end)) {
        const line = lines.at(-1);
        if (line && y < line[3] && y + h > line[1] && x < line[2] + 2 * h && x + w > line[0] - 2 * h) {
          line[0] = Math.min(x, line[0]);
          line[1] = Math.min(y, line[1]);
          line[2] = Math.max(x + w, line[2]);
          line[3] = Math.max(y + h, line[3]);
        } else lines.push([x, y, x + w, y + h]);
      }
      fragment.boxes = lines.map(([x, y, r, b]) => [
        (100 * x) / layout.width,
        (100 * y) / layout.height,
        (100 * (r - x)) / layout.width,
        (100 * (b - y)) / layout.height,
      ]);
      cursor = end;
      break;
    }
  }
  return fragments;
}
