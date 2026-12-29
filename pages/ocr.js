import { ocrPacks } from "./scan-page.js";
import { cleanScanText } from "./scan-text.js";
import { forTranslation } from "./text.js";

const dataRoot = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0";
const origins = new Set(["https://www.childrenslibrary.org", "https://www.togdazine.ru"]);

// The source sites permit image display but don't expose pixel data to browser scripts.
export function imageRequest(src) {
  const image = new URL(src);
  if (!origins.has(image.origin) || image.username || image.password || image.search || image.hash ||
      !/\.jpe?g$/i.test(image.pathname)) throw Error("Страница недоступна.");
  const url = new URL("https://wsrv.nl/");
  url.search = new URLSearchParams({url:image.href, w:"1800", h:"2400", fit:"inside", we:"1", output:"png"});
  return url;
}

// On illustrated pages the first pass can read bits of a drawing as isolated glyphs.
export function readLines(blocks, language) {
  let text = "", score = 0, discarded = 0, bottom, previousParagraph;
  for (const block of blocks || []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        let value = line.text.trim();
        // Tesseract inserts spaces between Japanese glyphs even within a word.
        if (language === "ja") value = value.replace(/([ぁ-ヿ一-鿿々]) +(?=[ぁ-ヿ一-鿿々])/gu, "$1");
        const letters = value.match(/\p{L}/gu)?.length || 0;
        if ((!letters && !/\d/u.test(value)) || /^[-–— ]*\d{1,4}[-–— ]*$/.test(value) ||
            (letters <= 2 && line.confidence < 60 && !/\d/u.test(value))) {
          discarded++;
          continue;
        }
        const {y0, y1} = line.bbox;
        if (text) {
          // OCR sometimes breaks a single sentence into separate blocks over illustrations.
          const gap = (y0 - bottom) / Math.max(1, y1 - y0);
          const spaced = gap > 1.2 || (gap > 0.75 && /[.!?…»”]$/u.test(text));
          const newParagraph = previousParagraph !== paragraph && !/[-‐\u00ad,;]$/u.test(text)
            && !/^\p{Ll}/u.test(value);
          const dialogue = /^[—–]\s/u.test(value);
          text += spaced || newParagraph || dialogue ? "\n\n" : "\n";
        }
        previousParagraph = paragraph;
        text += value;
        score += letters * (line.confidence - 35);
        bottom = y1;
      }
    }
  }
  return { text: forTranslation(cleanScanText(text)), score, discarded };
}

// Suppress colored artwork while preserving the dark ink. Reuse the downloaded image.
async function inkMask(bytes) {
  const image = await createImageBitmap(new Blob([bytes]));
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  image.close();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const dark = Math.max(data[i], data[i+1], data[i+2]) < 130;
    data[i] = data[i+1] = data[i+2] = dark ? 0 : 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export async function recognize(src, language, signal, progress) {
  if (!Object.hasOwn(ocrPacks, language)) throw Error("Не удалось определить язык. Выберите его вручную.");
  const response = await fetch(imageRequest(src), { signal, credentials:"omit", redirect:"error" });
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("image/"))
    throw Error("Не удалось загрузить скан из библиотеки.");
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();

  const { default: Tesseract } = await import("../ocr/tesseract.esm.min.js");
  signal.throwIfAborted();
  // AUTO can select the vertical model for traditional right-to-left columns.
  const pack = language === "ja" ? "jpn+jpn_vert" : ocrPacks[language];
  const script = pack.startsWith("script/");
  let worker;
  try {
    // The library reports language download failures via errorHandler.
    const result = await new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once:true });
      Tesseract.createWorker(pack.replace("script/", ""), Tesseract.OEM.LSTM_ONLY, {
        workerPath: new URL("../ocr/worker.min.js", import.meta.url).href,
        corePath: new URL("../ocr/", import.meta.url).href,
        workerBlobURL: false,
        langPath: dataRoot + (script ? "/script" : ""), gzip:false,
        cachePath:"kids-tales-atlas/fast-4.1.0",
        errorHandler:reject,
        logger: ({status, progress: fraction}) => {
          if (!signal.aborted && status === "recognizing text") progress(Math.round(fraction * 100));
        },
      }).then(async instance => {
        worker = instance;
        if (signal.aborted) return worker.terminate();
        await worker.setParameters({ tessedit_pageseg_mode:Tesseract.PSM.AUTO });
        const pass = async input => {
          signal.throwIfAborted();
          const { data } = await worker.recognize(input, {}, { blocks:true });
          return readLines(data.blocks, language);
        };
        const first = await pass(new Uint8Array(bytes));
        if ((first.discarded >= 2 || first.score < 1000) && typeof createImageBitmap === "function") {
          const mask = await inkMask(bytes).catch(() => null);
          if (mask) {
            const ink = await pass(mask);
            if (ink.score > first.score) return ink;
          }
        }
        return first;
      }).then(resolve, reject);
    });
    return result.text;
  } catch {
    throw Error("Не удалось распознать страницу.");
  } finally {
    await worker?.terminate();
  }
}
