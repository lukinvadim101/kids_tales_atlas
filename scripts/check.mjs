import assert from "node:assert/strict";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { openDatabase, root, readData } from "../server/db.mjs";
import { importSeed } from "./import.mjs";
import { catalogService } from "../server/catalog.mjs";
const dir = await mkdtemp(path.join(tmpdir(), "kids-tales-atlas-check-"));
const db = await openDatabase(dir);
try {
  const count = await importSeed(db);
  assert.ok(count === (await readData("icdl")).length);
  const countAll = async () =>
    Object.fromEntries(
      await Promise.all(
        [
          "works",
          "texts",
          "translations",
          "editions",
          "rights",
          "media",
          "work_places",
          "work_relationships",
          "external_readers",
          "discovery_facets",
        ].map(async (t) => [
          t,
          (await db.query("select count(*)::int as n from " + t)).rows[0].n,
        ]),
      ),
    );
  const before = await countAll();
  await importSeed(db);
  assert.deepEqual(await countAll(), before);
  const api = await catalogService(db),
    all = api.search(new URLSearchParams());
  for (const r of all) {
    assert.ok(
      r.places.length && r.languages.length && r.source_url && (r.readable || r.original_url),
      r.id,
    );
    const p = r.places[0];
    const filters = new URLSearchParams({
      country: p.country,
      period: r.era,
      genre: r.genre,
      language: r.languages[0],
    });
    assert.ok(
      api.search(filters).some((w) => w.id === r.id),
      r.id,
    );
    assert.ok(
      api.map(filters).some((m) => m.workIds.includes(r.id)),
      r.id,
    );
    if (r.image) await access(path.join(root, "public", r.image.url));
  }
  const external = api.search(new URLSearchParams({source:"icdl"}));
  assert.equal(external.length, (await readData("icdl")).length);
  assert.equal(api.icdl.selected_records, external.length);
  assert.ok(api.icdl.language_index.categories.length >= 70);
  for (const work of external) {
    assert.ok(!work.readable && !work.full_text_available && !work.audio_generation_allowed && !work.preview_available);
    assert.equal(work.access_mode, "external");
    const detail = await api.detail(work.id);
    assert.ok(Number.isInteger(detail.scan_page_count) && detail.scan_page_count > 0);
    assert.equal(detail.id, "icdl-" + detail.source_identifier);
    assert.equal(detail.texts.length + detail.media.length, 0);
    assert.ok(detail.rights.length && detail.editions.length && detail.original_url.startsWith("https://www.childrenslibrary.org/"));
    assert.ok(work.places.some(p=>p.role==="publication"));
    for (const [category, values] of Object.entries(work.facets)) {
      assert.ok(api.search(new URLSearchParams({[category]:values[0]})).some(r=>r.id===work.id));
    }
  }
  assert.equal((await api.detail("icdl-semcarn_00330003")).scan_page_count, 64);
  const kenyan = api.search(new URLSearchParams({country:"Kenya",language:"sw",source:"icdl"}));
  assert.ok(kenyan.length && kenyan.every(r=>r.source_id==="icdl"));
  assert.equal(api.search(new URLSearchParams({origin:"Kenya",source:"icdl"})).length,0);
  const togda = api.search(new URLSearchParams({source: "togda"}));
  assert.equal(togda.length, (await readData("togda")).length);
  assert.equal(all.length, external.length + togda.length);
  for (const row of togda) {
    const detail = await api.detail(row.id);
    assert.ok(detail.scan_pages.length > 0);
    assert.equal(detail.scan_page_count, detail.scan_pages.length);
    for (const scan of detail.scan_pages) assert.match(scan, /^\/(images\/gallery|upload\/images)\//);
  }
  assert.ok(all.every(work => !("color" in work.facets)));
  assert.equal(await api.detail("alice-in-wonderland"), null);
  assert.equal(api.search(new URLSearchParams({source:"pg"})).length, 0);
  console.log("Checked", all.length, "catalog entries and their reading records.");
} finally {
  await db.close();
  await rm(dir, { recursive: true, force: true });
}
