import { locale, t } from "./catalog-language.js";
const paths = {
  quill:'<path d="M3 21 17 7M6 15C6 7 15 2 21 3c0 6-5 14-13 14"/>',
  pages:'<rect x="3" y="4" width="14" height="16" rx="2"/><path d="M20 7v12M7 9h6M7 13h5"/>',
  zoom:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
  play:'<path d="m8 5 10 7-10 7Z" fill="currentColor"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
  parallel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  translate:'<path d="M2 6h12M8 3v3m3 0c-1 5-4 8-8 11m2-8c2 4 4 6 7 8m1 3 4-11 5 11m-7-4h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  reset: '<path d="M3 4v6h6M3.5 10a9 9 0 1 1 2 8"/>',
  shuffle:
    '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-5m2-4c2-2 3-3 5-3h3m-4-4 4 4-4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l4 2"/>',
  sliders:
    '<path d="M3 7h7m4 0h7M3 17h11m4 0h3"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  books:
    '<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  headphones:
    '<path d="M4 14v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
};
export const icon = (name) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[name] || "") +
  "</svg>";
export const hydrate = () =>
  document
    .querySelectorAll("i[data-icon]")
    .forEach((n) => (n.outerHTML = icon(n.dataset.icon)));
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
// GDL includes regional varieties and languages outside the browser's display-name data.
const languageNames = new Intl.DisplayNames(locale, { type:"language", fallback:"none" });
const names = {
  abi:"Abidji", aik:"Akyé", akb:"Angkola Mandailing", any:"Agni", bci:"Baoulé", bdq:"Bahnar",
  bet:"Bété", bxk:"Bukusu", cak:"Kaqchikel", cja:"Cham", dag:"Dagbani", dna:"Lani", dty:"Dotyali",
  ede:"Ede", enq:"Enga", fat:"Fante", "gbi-x-lo":"Galela-loloda", gjn:"Gonja", grt:"Garo",
  "id-x-be":"Bengkulu", jax:"Malay Jambi", jra:"Jrai", "jv-x-ce":"Javanese (Central Java)",
  "jv-x-ea":"Javanese (East Java)", kak:"Kalanguya", ksw:"S’gaw Karen", kvr:"Kerinci", kzc:"Koulango",
  lon:"Malawi Lomwe", lwg:"Wanga", mhy:"Dayak Maanyan", mlq:"Malinké", mnn:"Mnong", mqy:"Manggarai",
  "ms-x-lar-ent":"Larantuka", "ms-x-ri":"Malay Riau", mui:"Palembang", myk:"Mamara Senoufo",
  neb:"Toura", nij:"Dayak Ngaju", nsp:"Nepali Sign Language", pbt:"Southern Pashto", pbu:"Northern Pashto",
  pns:"Ponosakan", ptu:"Mee", rki:"Marma", sck:"Sadri", sen:"Sénoufo", taj:"Tamang", thl:"Dangaura Tharu",
  tnw:"Tonsawang", trp:"Tripura (Kokborok)", "tw-x-akuapem":"Akuapem Twi", "tw-x-ashanti":"Ashanti Twi",
  woc:"Yacouba", xmm:"Melayu Manado", xsm:"Kasem", yao:"Yao",
};
let catalogNames = {};
export function setLanguageNames(labels) {
  catalogNames = labels || {};
}
export function lang(code) {
  if (code === "und") return t("Язык неизвестен");
  if (Object.hasOwn(names, code)) return names[code];
  const label = Object.hasOwn(catalogNames, code) && catalogNames[code];
  if (label === code && code.includes("-")) {
    const base = code.split("-")[0];
    if (Object.hasOwn(catalogNames, base)) return catalogNames[base] + " (" + code + ")";
  }
  if (label && (code.includes("-x-") || code === "tl")) return label;
  return languageNames.of(code.split("-x-")[0]) || label || code;
}
export const link = (url, label) =>
  '<a href="' +
  esc(url) +
  '" rel="noreferrer" target="_blank">' +
  esc(label) +
  "</a>";
export const $ = (s) => document.querySelector(s);
export async function get(url) {
  const r = await fetch(url).catch(() => { throw Error(t("Каталог недоступен.")); });
  if (!r.ok)
    throw Error(
      r.status === 404
        ? t("Книга не найдена.")
        : t("Каталог недоступен."),
    );
  return r.json();
}
