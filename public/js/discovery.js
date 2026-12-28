// Filtered catalog rows are the sole source of candidates for every journey.
const pick = (rows) => rows[Math.floor(Math.random() * rows.length)];
export class Journey {
  constructor() {
    this.seen = new Set();
    this.previous = null;
  }
  next(rows, mode) {
    let pool = rows.filter((w) => w.places.length);
    if (!pool.length) return null;
    const fresh = pool.filter((w) => !this.seen.has(w.id));
    if (fresh.length) pool = fresh;
    else this.seen.clear();
    if (mode === "slow") {
      const annotated = pool.filter(
        (w) => w.summary && (w.image || w.readable),
      );
      if (annotated.length) pool = annotated;
    }
    if (mode === "weird") {
      const frequencies = new Map();
      for (const w of rows)
        for (const l of w.languages)
          frequencies.set(l, (frequencies.get(l) || 0) + 1);
      const last = this.previous;
      const score = (w) =>
        (last &&
        !w.places.some((p) => last.places.some((q) => q.country === p.country))
          ? 2
          : 0) +
        (last && w.era !== last.era ? 1 : 0) +
        (w.languages.length
          ? 1 / Math.min(...w.languages.map((l) => frequencies.get(l)))
          : 0);
      const best = Math.max(...pool.map(score));
      pool = pool.filter((w) => score(w) === best);
    }
    const work = pick(pool);
    this.seen.add(work.id);
    this.previous = work;
    return { work, place: pick(work.places) };
  }
}
