export function icdlBookUrl(path) {
  // Navigation paths are relative to the ICDL books directory.
  return new URL(path.replace(/^\/(?!\/)/, ""), "https://www.childrenslibrary.org/library/books/").href;
}
