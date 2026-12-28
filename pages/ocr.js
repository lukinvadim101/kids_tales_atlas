import { ocrPacks } from "./scan-page.js";
import { cleanScanText } from "./scan-text.js";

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

export async function recognize(src, language, signal, progress) {
  if (!Object.hasOwn(ocrPacks, language)) throw Error("Не удалось определить язык. Выберите его вручную.");
  const response = await fetch(imageRequest(src), { signal, credentials:"omit", redirect:"error" });
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("image/"))
    throw Error("Не удалось загрузить скан из библиотеки.");
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();

  const { default: Tesseract } = await import("../ocr/tesseract.esm.min.js");
  signal.throwIfAborted();
  const pack = ocrPacks[language];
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
        return worker.recognize(new Uint8Array(bytes));
      }).then(resolve, reject);
    });
    return cleanScanText(result.data.text.trim());
  } catch {
    throw Error("Не удалось распознать страницу.");
  } finally {
    await worker?.terminate();
  }
}
