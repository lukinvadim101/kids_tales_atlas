// Read earlier keys on the same origin. All new saves use the current name.
const current = "kids-tales-atlas";
const namespaces = [current, "kids-tales-echo", "world-story-atlas"];

export const storageKey = suffix => current + "." + suffix;

export function readStored(suffix) {
  for (const namespace of namespaces) {
    try {
      const raw = localStorage.getItem(namespace + "." + suffix);
      if (raw !== null) return JSON.parse(raw);
    } catch { /* Ignore unavailable or malformed entries. */ }
  }
}

export function savedScanIds() {
  const ids = new Set();
  const prefixes = namespaces.map(name => name + ".scan.");
  for (const key of Object.keys(localStorage)) {
    const prefix = prefixes.find(value => key.startsWith(value));
    if (prefix) ids.add(key.slice(prefix.length));
  }
  return ids;
}
