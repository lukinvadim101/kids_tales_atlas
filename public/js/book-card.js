import { esc, icon } from "./ui.js";

export function bookCard(href, cover, title, metadata, author) {
  const full = cover?.replace(/-thumb20-mini\.jpg$/, "-thumb20.jpg");
  const fallback = full !== cover && cover ? ' data-fallback="' + esc(cover) + '"' : "";
  const art = cover
    ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="' + esc(full) + '"' + fallback + '>' + icon("books")
    : icon("books");
  return '<a class="book" href="' + esc(href) + '"><div class="cover">' + art +
    '</div><h2 dir="auto">' + esc(title) + '</h2>' +
    (author ? '<p class="book-author" dir="auto">' + esc(author) + '</p>' : '') +
    '<p>' + esc(metadata) + '</p></a>';
}
