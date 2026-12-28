import { ocrPacks } from "../public/js/scan-page.js";
import { mkdir, access, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const directory = new URL("../.local/tessdata/", import.meta.url);
await mkdir(directory, {recursive: true});
const files = [...new Set(["osd", "jpn_vert", ...Object.values(ocrPacks).flatMap(pack => pack.split("+"))])];
await mkdir(new URL("script/", directory), {recursive:true});
async function install(code) {
  const name = code + ".traineddata";
  const destination = fileURLToPath(new URL(name, directory));
  try { await access(destination); return; } catch {}
  const response = await fetch("https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/" + name);
  if (!response.ok) throw Error("Cannot download " + name + ": " + response.status);
  const temporary = destination + "." + process.pid + ".tmp";
  await writeFile(temporary, Buffer.from(await response.arrayBuffer()));
  await rename(temporary, destination);
  console.log("Installed " + name);
}
for (let i = 0; i < files.length; i += 4) {
  await Promise.all(files.slice(i, i + 4).map(install));
}
