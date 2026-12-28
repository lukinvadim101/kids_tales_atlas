const library = "https://www.childrenslibrary.org/";
const rightsNotice = "Personal reading at ICDL. Reuse and audio generation have not been licensed to the atlas.";
const subjectFields = new Set(["genre", "format", "character", "shape", "reality", "theme", "motif"]);

export async function writeFacets(tx, work, facets) {
  await tx.query("DELETE FROM discovery_facets WHERE work_id=$1", [work]);
  for (const [category, entries] of Object.entries(facets)) {
    if (!subjectFields.has(category)) throw Error("Unknown discovery facet " + category);
    for (const {value, evidence} of entries) {
      if (!value || !evidence?.startsWith("https://")) throw Error("Missing classification evidence for " + work);
      await tx.query("INSERT INTO discovery_facets VALUES ($1,$2,$3,$4)", [work, category, value, evidence]);
    }
  }
}

export async function importIcdl(tx, records, placeFor, put, periodOf) {
  await put(tx, "sources", {
    id:"icdl", name:"International Children's Digital Library", source_type:"Digital library",
    url:library, access_method:"Curated public catalog records", terms_url:library,
    license:"Item-specific; external reading only", attribution_requirements:"Catalog record and original reader link",
    last_checked:records.map(r => r.checkedOn).sort().at(-1),
  });
  for (const r of records) {
    const id = "icdl-" + r.key;
    if (!/^[a-z_0-9]+$/.test(r.key) || !r.title || !r.languages.length || !r.publicationPlaces.length)
      throw Error("Missing ICDL bibliographic facts for " + id);
    const base = new URL(r.source);
    if (base.origin !== "https://www.childrenslibrary.org" || !base.pathname.endsWith("/" + r.key + "/index.html") ||
        r.reader !== new URL("book/index.html", base).href || r.reuse !== "link-only")
      throw Error("Unverified ICDL reader or rights for " + id);
    const author = r.contributors.filter(c => c.roles.some(v => /^(author|writer|adaptor)$/i.test(v))).map(c => c.name).join(", ");
    const authorId = author ? encodeURIComponent(author) : null;
    if (authorId) await put(tx, "authors", {id:authorId, name:author, source_url:r.source});
    const genre = r.facets.genre?.[0]?.value || "Children’s literature";
    await put(tx, "genres", {id:genre, name:genre});
    await put(tx, "works", {id, title:r.title, original_title:r.originalTitle, alternative_titles:r.alternativeTitles,
      summary:r.summary, work_type:"Cataloged book", genre, estimated_creation_period:periodOf(r.year),
      author_id:authorId, source_url:r.source, source_id:"icdl", source_identifier:r.key,
      verification_status:"Source-linked catalog record", version_year:r.year, year_evidence:r.source,
      age_suitability:"Children’s literature"});
    const year = r.year || null;
    const editionId = id + "/edition";
    await put(tx, "editions", {id:editionId, title:r.title, publisher:r.publisher, publication_year:year,
      source_url:r.source, isbn:r.isbn13, rights_status:rightsNotice});
    await tx.query("INSERT INTO work_editions VALUES ($1,$2) ON CONFLICT DO NOTHING", [id, editionId]);
    await tx.query("INSERT INTO work_identifiers(scheme,identifier,work_id) VALUES ('icdl',$1,$2) ON CONFLICT DO NOTHING", [r.key, id]);
    await tx.query("DELETE FROM work_places WHERE work_id=$1", [id]);
    const locations = [...r.publicationPlaces.map(p=>({name:p, role:"publication"})), ...(r.settings || []).map(p=>({name:p,role:"setting"}))];
    for (const p of locations) {
      const place = placeFor.get(p.name);
      if (!place) throw Error("Unknown ICDL geography " + p.name);
      await tx.query("INSERT INTO work_places(work_id,place_id,role,evidence_url) VALUES ($1,$2,$3,$4)", [id,place.id,p.role,r.source]);
    }
    await put(tx,"rights",{id:id+"/rights",edition_id:editionId,jurisdiction:"ICDL terms of access",
      rights_status:"External personal reading only",license:rightsNotice,evidence_url:r.source,verification_date:r.checkedOn});
    await tx.query(`INSERT INTO external_readers(work_id,original_url,edition_languages,source_language_labels,source_date,contributors,cover_reference_url,rights_notice,checked_on)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(work_id) DO UPDATE SET
        original_url=excluded.original_url,edition_languages=excluded.edition_languages,source_language_labels=excluded.source_language_labels,
        source_date=excluded.source_date,contributors=excluded.contributors,cover_reference_url=excluded.cover_reference_url,
        rights_notice=excluded.rights_notice,checked_on=excluded.checked_on`,
      [id,r.reader,r.languages,r.languageLabels,r.sourceDate,JSON.stringify(r.contributors),r.coverReference,rightsNotice,r.checkedOn]);
    await writeFacets(tx,id,r.facets);
  }
}
