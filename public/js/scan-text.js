// Google Books stamps can be split across OCR lines or appended to the last sentence.
const stamp = /(?:^|\s+)(?:digiti[zs]ed|digitalizad[oa]|оцифрован[оа]?)(?:\s+(?:by|por|компанией))?\s+google[.®©]?(?=\s*$|[ \t]*\r?\n)/giu;

export function cleanScanText(text) {
  if (!text) return text;
  const cleaned = text.replace(stamp, "");
  return cleaned === text ? text : cleaned.trim();
}

export function scanParagraphs(text) {
  return cleanScanText(text).split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
}
