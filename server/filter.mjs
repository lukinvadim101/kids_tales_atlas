// Shared by the HTTP service and its integration checks. All predicates compose.
export function filterCatalog(rows, params) {
  const get = (key) => (params.get(key) || "").trim().toLowerCase();
  const has = (values, query) =>
    !query || values.some((v) => v?.toLowerCase() === query);
  const q = get("q");
  return rows.filter((row) => {
    const places = row.places.flatMap((p) => [
      p.id,
      p.name,
      p.country,
      p.region,
    ]);
    const searchable = [
      row.title,
      row.original_title,
      row.author,
      row.genre,
      row.cultural_origin,
      row.summary,
      ...(row.alternative_titles || []),
      ...Object.values(row.facets || {}).flat(),
      ...(row.contributors || []).map(c => c.name),
      ...places,
    ];
    return (
      (!q || searchable.some((v) => v?.toLowerCase().includes(q))) &&
      has(places, get("country")) &&
      has([row.era || "Undated"], get("period")) &&
      has([row.setting_era || "Unknown"], get("setting")) &&
      has([row.genre, ...(row.facets?.genre || [])], get("genre")) &&
      has([row.source_id], get("source")) && has([row.access_mode], get("access")) &&
      ["shape","format","character","reality","theme","motif"].every(key => has(row.facets?.[key] || [], get(key))) &&
      has(row.languages, get("language")) &&
      has([row.age_suitability], get("age")) &&
      has(
        [
          row.cultural_origin,
          ...row.places.filter((p) => ["origin","literary tradition","collection region"].includes(p.role)).map((p) => p.name),
        ],
        get("origin"),
      ) &&
      has([...row.media_types, ...(row.readable ? ["text"] : [])], get("media"))
    );
  });
}
export function geographicGroups(rows) {
  const groups = new Map();
  for (const row of rows)
    for (const p of row.places) {
      if (!groups.has(p.id)) groups.set(p.id, { ...p, workIds: [] });
      const ids = groups.get(p.id).workIds;
      if (!ids.includes(row.id)) ids.push(row.id);
    }
  return [...groups.values()];
}
