import { togdaCatalog } from "./togda.mjs";
import { navigationReader } from "./navigation-reader.mjs";
import { readData } from "./db.mjs";
import { filterCatalog, geographicGroups } from "./filter.mjs";
const activeSources = ["icdl"];

export async function catalogService(db) {
  const extraDetail = await navigationReader();
  await db.query(`
    INSERT INTO icdl_book_cards (source_identifier, metadata)
    SELECT key, value FROM jsonb_each($1::jsonb)
    ON CONFLICT (source_identifier) DO UPDATE SET metadata = EXCLUDED.metadata
    WHERE icdl_book_cards.metadata IS DISTINCT FROM EXCLUDED.metadata
  `, [JSON.stringify(await readData("icdl-details"))]);
  async function withBookCard(work) {
    if (!work || work.source_id !== "icdl") return work;
    const {rows: [card]} = await db.query("SELECT metadata FROM icdl_book_cards WHERE source_identifier=$1", [work.source_identifier]);
    if (!card) return work;
    return {...work, book_card:card.metadata, contributors:card.metadata.contributors || work.contributors,
      abstract:card.metadata.Abstract || null};
  }
  const { rows: results } = await db.query(
    `SELECT c.*, w.source_id, w.source_identifier, w.alternative_titles, s.name AS source_name,
      e.original_url, e.edition_languages, e.source_language_labels, e.source_date, e.contributors, e.cover_reference_url,
      e.rights_notice, EXISTS(SELECT 1 FROM translations t WHERE t.work_id=c.id) AS translation_available,
      (SELECT left(t.content,150) FROM texts t WHERE t.work_id=c.id ORDER BY (kind='Translation'),t.id LIMIT 1) AS opening,
      COALESCE((SELECT jsonb_object_agg(f.category,f.labels) FROM
        (SELECT category,array_agg(value ORDER BY value) AS labels FROM discovery_facets
        WHERE work_id=c.id GROUP BY category) f),'{}'::jsonb) AS facets
      FROM catalog c JOIN works w ON w.id=c.id JOIN sources s ON s.id=w.source_id
      LEFT JOIN external_readers e ON e.work_id=c.id WHERE w.source_id = ANY($1::text[]) ORDER BY c.title,c.id`,
    [activeSources],
  );
  const rows = results.map(({edition_languages, ...row}) => ({
    ...row, languages:edition_languages || row.languages,
    access_mode:row.original_url ? "external" : "local",
    date_basis:row.original_url ? "Edition publication" : "Work or literary version",
    full_text_available:row.readable, audio_generation_allowed:row.source_id === "pg" && row.readable,
    preview_available:!!row.image, rights_notice:row.rights_notice || "Public domain in the USA",
  }));
  const togda = await togdaCatalog();
  rows.push(...togda.rows);
  const pageCounts = new Map((await readData("icdl")).map(record =>
    ["icdl-" + record.key, record.pageCount]));

  const { rows: eras } = await db.query(
    "SELECT * FROM eras ORDER BY start_year NULLS LAST,id",
  );
  return {
    search: (params) => filterCatalog(rows, params),
    map: (params) => geographicGroups(filterCatalog(rows, params)),
    eras,
    icdl:{
      name:"International Children's Digital Library", url:"https://www.childrenslibrary.org/",
      scope:"Selected catalog records", selected_records:rows.filter(r=>r.source_id==="icdl").length,
      language_index:await readData("icdl-languages"),
    },
    async detail(id) {
      const work = rows.find((w) => w.id === id);
      if (!work) return withBookCard(await extraDetail(id));
      if (work.source_id === "togda") return {
        ...work, scan_pages: togda.pages.get(id), related: [], rights: [],
        editions: [{title: work.title, source_url: work.source_url, publisher: work.publishers.join(", ")}]
      };
      const query = async (sql) => (await db.query(sql, [id])).rows;
      let readingLanguage = work.languages?.length === 1 ? work.languages[0] : null;
      if (!readingLanguage && work.original_url && pageCounts.has(id)) {
        const prefix = new URL("images/", work.original_url).href + work.source_identifier + "-";
        const found = await db.query("SELECT DISTINCT language FROM scan_readings WHERE starts_with(image_url,$1) AND source_choice='auto' AND original<>'' AND language<>'und' LIMIT 2", [prefix]);
        if (found.rows.length === 1) readingLanguage = found.rows[0].language;
      }
      return withBookCard({
        ...work,
        reading_language: readingLanguage,
        ...(pageCounts.has(id) && { scan_page_count: pageCounts.get(id) }),
        references:[],
        texts: await query(
          "SELECT t.*,tr.publication_date,COALESCE(tr.translator,t.translator_credit) AS translator FROM texts t LEFT JOIN translations tr ON tr.id=t.id WHERE t.work_id=$1 ORDER BY (tr.id IS NOT NULL),t.language,t.id",
        ),
        editions: await query(
          "SELECT e.* FROM editions e JOIN work_editions we ON we.edition_id=e.id WHERE we.work_id=$1 ORDER BY e.id",
        ),
        media: await query("SELECT * FROM media WHERE work_id=$1 ORDER BY id"),
        facet_evidence:await query("SELECT category,value,evidence_url FROM discovery_facets WHERE work_id=$1 ORDER BY category,value"),
        rights: await query(
          "SELECT r.* FROM rights r WHERE work_id=$1 OR edition_id IN (SELECT edition_id FROM work_editions WHERE work_id=$1) OR translation_id IN (SELECT id FROM translations WHERE work_id=$1) OR media_id IN (SELECT id FROM media WHERE work_id=$1)",
        ),
        related: await query(
          "SELECT r.relationship_type,r.description,r.evidence_url,w.id,w.title FROM work_relationships r JOIN works w ON w.id=r.related_work_id WHERE r.work_id=$1",
        ),
      });
    },
  };
}
