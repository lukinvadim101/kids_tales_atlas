export function scanPageUrl(work, page, thumbnail = false) {
  if (work.source_id === "demo") return work.source_url;
  if (work.source_id === "togda") {
    const path = work.scan_pages[page - 1];
    return new URL(thumbnail ? path.replace("/1170/", "/555/") : path, work.source_url).href;
  }
  return new URL(`images/${work.source_identifier}-${work.scan_pages?.[page - 1] ?? String(page).padStart(4, "0")}-thumb20${thumbnail ? "-mini" : ""}.jpg`, work.original_url).href;
}
// Prefer language-specific OCR. Use script models where no dedicated pack exists.
export const ocrPacks = {
  am:"amh", ar:"ara", de:"deu", el:"ell", en:"eng", es:"spa", fa:"fas", fi:"fin",
  fr:"fra", gu:"guj", he:"heb", hi:"hin", hr:"hrv", hu:"hun", it:"ita", ja:"jpn",
  kn:"kan", la:"lat", mi:"mri", mk:"mkd", mn:"mon", mr:"mar", ms:"msa",
  "ms-Arab":"script/Arabic", nl:"nld", no:"nor", pl:"pol", prs:"fas", ps:"pus",
  pt:"por", qu:"que", rar:"script/Latin", ru:"rus", sk:"slk", sl:"slv",
  sn:"script/Latin", sr:"srp+srp_latn", sv:"swe", sw:"swa", ta:"tam", te:"tel",
  tl:"fil", tr:"tur", ur:"urd", yi:"yid"
};
export const sourceLanguages = Object.keys(ocrPacks);
export const targetLanguages = ["ru", "en", "es"];
