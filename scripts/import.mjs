import { importIcdl } from "./import-icdl.mjs";
import { pathToFileURL } from "node:url";
import { openDatabase, readData } from "../server/db.mjs";

const periods = [
  ["Prehistory", null, -3501],
  ["Ancient civilizations", -3500, -801],
  ["Classical antiquity", -800, 499],
  ["Medieval", 500, 1499],
  ["Early modern", 1500, 1799],
  ["Modern", 1800, 1944],
  ["Contemporary", 1945, null],
  ["Future and fictional worlds", null, null],
  ["Undated", null, null],
];
const periodOf = (y) =>
  y == null
    ? "Undated"
    : periods
        .slice(0, 7)
        .find(
          ([, a, b]) => (a === null || a <= y) && (b === null || b >= y),
        )?.[0];
async function put(tx, table, row) {
  // Column and table names are constants chosen by this importer, never input identifiers.
  const keys = Object.keys(row);
  const updates = keys
    .filter((k) => k !== "id")
    .map((k) => k + "=excluded." + k);
  await tx.query(
    "INSERT INTO " +
      table +
      " (" +
      keys.join(",") +
      ") VALUES (" +
      keys.map((_, i) => "$" + (i + 1)).join(",") +
      ") ON CONFLICT(id) DO UPDATE SET " +
      [...updates, "updated_at=now()"].join(","),
    Object.values(row).map((v) => v ?? null),
  );
}

export async function importSeed(db) {
  const [places, records] = await Promise.all(["places", "icdl"].map(readData));
  const placeFor = new Map(places.map(place => [place.name, place]));
  await db.transaction(async tx => {
    for (const [id, start_year, end_year] of periods)
      await put(tx, "eras", {
        id,
        name: id,
        start_year,
        end_year,
        dating_precision: "Editorial interval",
      });
    for (const p of places)
      await put(tx, "places", {
        id: p.id,
        name: p.name,
        alternative_names: p.alternative_names,
        country: p.country,
        region: p.region,
        latitude: p.latitude,
        longitude: p.longitude,
        wikidata_id: p.wikidata_id,
        source_url: p.source_url,
      });
    await importIcdl(tx, records, placeFor, put, periodOf);
  });
  return records.length;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const db = await openDatabase();
  try {
    console.log("Imported", await importSeed(db), "works.");
  } finally {
    await db.close();
  }
}
