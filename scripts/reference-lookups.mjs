// Exact-record, on-demand bibliographic lookups. No protected media is fetched.
import { writeFile, rename } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { root } from "../server/db.mjs";
import { isbn13 } from "./identifiers.mjs";

async function metadata(url) {
  const res = await fetch(url, {
    headers:{Accept:"application/json","User-Agent":"KidsTalesAtlas/2.0 (bibliographic lookup)"},
    signal:AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Error("Metadata lookup failed: " + res.status + " at " + url);
  return res.json();
}

export async function openLibraryEdition(isbn) {
  const normalized = isbn13(isbn);
  const url = "https://openlibrary.org/isbn/" + normalized + ".json";
  const edition = await metadata(url);
  if (!/^\/books\/OL\d+M$/.test(edition.key) ||
      ![...(edition.isbn_13 || []), ...(edition.isbn_10 || [])].some(n => {
        try { return isbn13(n) === normalized; } catch { return false; }
      }))
    throw Error("Open Library did not identify the requested ISBN");
  return {source_name:"Open Library",title:edition.title,url:"https://openlibrary.org"+edition.key,
    note:"Edition matched by ISBN " + normalized, evidence_url:url};
}

export async function commonsFile(title) {
  if (!title.startsWith("File:") || title.includes("|")) throw Error("Expected one exact Commons file title");
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.search = new URLSearchParams({action:"query",format:"json",formatversion:"2",prop:"imageinfo",
    iiprop:"url|extmetadata",titles:title});
  const data = await metadata(url);
  const item = data.query?.pages?.[0]?.imageinfo?.[0];
  const license = item?.extmetadata?.LicenseShortName?.value;
  if (!item || !license) throw Error("File or rights metadata missing");
  return {source_name:"Wikimedia Commons",title:item.descriptionurl.split("File:").at(-1).replaceAll("_"," "),
    url:item.descriptionurl, note:"Source scan · " + license, evidence_url:url.href};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const references = {
    "icdl-abunuwa_00460003":[await openLibraryEdition("9966960902")],
    "pg-35853-green-willow":[await commonsFile("File:Green willow and other Japanese fairy tales (IA cu31924023266855).pdf")],
  };
  const target = path.join(root,"data","bibliography.json");
  await writeFile(target + ".tmp", JSON.stringify(references,null,2) + "\n");
  await rename(target + ".tmp",target);
}
