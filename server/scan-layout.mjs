import jpeg from "jpeg-js";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

import { ocrPacks as packs } from "../public/js/scan-page.js";
export { packs };
const directory = fileURLToPath(new URL("../.local/tessdata/", import.meta.url));

async function recognize(bytes, pack, mode, filterNoise = false) {
  const stdout = await new Promise((resolve, reject) => {
    const child = execFile("tesseract", ["stdin", "stdout", "--tessdata-dir", directory, "-l", pack,
      "--psm", mode, "-c", "thresholding_method=2", "-c", "tessedit_create_tsv=1"],
      {timeout: 45000, maxBuffer: 4 * 1024 * 1024}, (error, text) => {
        if (error) reject(Error("Проверьте установку Tesseract и выполните node scripts/setup-scan-ocr.mjs."));
        else resolve(text);
      });
    child.stdin.on("error", () => {}); // execFile reports startup and timeout errors.
    child.stdin.end(bytes);
  });
  const words = [];
  let oversized = false;
  let width, height, previousLine, previousBlock, original = "", score = 0;
  for (const line of stdout.trimEnd().split("\n").slice(1)) {
    const [level,,block,para,row,,left,top,w,h,conf,text] = line.split("\t");
    if (level === "1") { width = +w; height = +h; }
    if (level !== "5" || !text?.trim()) continue;
    // Full-page illustrations and scan borders sometimes become isolated "words".
    if (filterNoise && +conf < 40 && (+h > height * 0.5 || +w > width * 0.9)) {
      oversized = true;
      continue;
    }
    if (filterNoise && +conf < 20 && text.length <= 3) continue;
    const lineId = [block,para,row].join(".");
    const paragraph = [block,para].join(".");
    if (words.length) original += previousBlock !== paragraph ? "\n\n" : previousLine !== lineId ? "\n" : pack.startsWith("jpn") ? "" : " ";
    original += text;
    words.push({text, box:[+left,+top,+w,+h]});
    score += Math.max(0, Number(conf) - 40) * Array.from(text).length;
    previousBlock = paragraph;
    previousLine = lineId;
  }
  if (!(width > 0 && height > 0)) throw Error("Не удалось измерить страницу.");
  const result = {original, layout:{width,height,words}, score};
  // A picture spanning most of the page can absorb the first word of a single line.
  // Retry only that band. Keep the first pass if the recognizer loses existing words.
  if (oversized && words.length >= 2 && !original.includes("\n") && bytes[0] === 255 && bytes[1] === 216) {
    return retryLine(bytes, pack, result).catch(() => result);
  }
  return result;
}

async function retryLine(bytes, pack, initial) {
  const {width, height, words} = initial.layout;
  const top = Math.min(...words.map(w => w.box[1]));
  const bottom = Math.max(...words.map(w => w.box[1] + w.box[3]));
  const y = Math.max(0, top - Math.round((bottom - top) * 0.18));
  const rows = Math.min(height, bottom + Math.round((bottom - top) * 0.24)) - y;
  if (rows >= height / 2) return initial;
  const image = jpeg.decode(bytes, {maxResolutionInMP: 12, maxMemoryUsageInMB: 192});
  if (image.width !== width || image.height !== height) return initial;
  const gray = Buffer.alloc(width * rows);
  for (let i = 0; i < gray.length; i++) gray[i] = image.data[4 * (y * width + i) + 1];
  const band = Buffer.concat([Buffer.from("P5\n" + width + " " + rows + "\n255\n"), gray]);
  const retry = await recognize(band, pack, "7", true);
  const normalize = s => s.replace(/[\s\u200c\u200d]/gu, "");
  if (retry.score <= initial.score || !normalize(retry.original).includes(normalize(initial.original))) return initial;
  for (const word of retry.layout.words) word.box[1] += y;
  return {...retry, layout:{width, height, words:retry.layout.words}};
}

export async function scanLayout(bytes, language, filterNoise = false) {
  const horizontal = await recognize(bytes, packs[language] || "eng", language === "ja" ? "3" : "1", filterNoise);
  if (language !== "ja") return horizontal;
  const vertical = await recognize(bytes, "jpn_vert", "1", filterNoise);
  const best = vertical.score > horizontal.score ? vertical : horizontal;
  // On illustration-only pages Tesseract can assemble low-confidence strokes into kana.
  const letters = best.original.replace(/\s/g, "").length;
  if (best.score < letters * 10) return {...best, original:"", layout:{...best.layout, words:[]}};
  return best;
}
