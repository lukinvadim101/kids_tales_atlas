import { esc, icon } from "./ui.js";

export function bookCard(href, cover, title, metadata, author) {
  const art = cover
    ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="' + esc(cover) + '">' + icon("books")
    : icon("books");
  return '<a class="book" href="' + esc(href) + '"><div class="cover">' + art +
    '</div><h2 dir="auto">' + esc(title) + '</h2>' +
    (author ? '<p class="book-author" dir="auto">' + esc(author) + '</p>' : '') +
    '<p>' + esc(metadata) + '</p></a>';
}
