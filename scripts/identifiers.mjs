// Identifiers belong to their bibliographic level. Many stories can share one anthology ISBN.
export function isbn13(value) {
  if (!value) return null;
  let s = String(value).toUpperCase().replace(/[\s-]/g, "");
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce(
      (n, c, i) => n + (c === "X" ? 10 : Number(c)) * (10 - i),
      0,
    );
    if (sum % 11) throw Error("Invalid ISBN-10 checksum");
    s = "978" + s.slice(0, 9);
  } else if (!/^97[89]\d{10}$/.test(s)) throw Error("Invalid ISBN");
  const check =
    (10 -
      ([...s.slice(0, 12)].reduce(
        (n, c, i) => n + Number(c) * (i % 2 ? 3 : 1),
        0,
      ) %
        10)) %
    10;
  if (s.length === 13 && Number(s[12]) !== check)
    throw Error("Invalid ISBN-13 checksum");
  return s.slice(0, 12) + check;
}
export async function resolveIdentifiers(tx, level, fallback, identifiers) {
  const table = level === "work" ? "work_identifiers" : "edition_identifiers",
    column = level + "_id";
  const matches = new Set();
  for (const [scheme, id] of identifiers) {
    const { rows } = await tx.query(
      "SELECT " +
        column +
        " AS id FROM " +
        table +
        " WHERE scheme=$1 AND identifier=$2",
      [scheme, id],
    );
    if (rows.length) matches.add(rows[0].id);
  }
  if (matches.size > 1)
    throw Error("Conflicting " + level + " identifiers for " + fallback);
  return [...matches][0] || fallback;
}
export async function registerIdentifiers(tx, level, id, identifiers) {
  const table = level === "work" ? "work_identifiers" : "edition_identifiers",
    column = level + "_id";
  for (const [scheme, value] of identifiers)
    await tx.query(
      "INSERT INTO " +
        table +
        "(scheme,identifier," +
        column +
        ") VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [scheme, value, id],
    );
}
