# Architecture

## One catalog, two entry points

The [library registry](../catalog/index.mjs) loads offline snapshots through one adapter per library. The ICDL adapter enriches 4,469 navigation records with 44 curated editions. The Togda adapter supplies 382 entries. The GDL adapter adds 10,060 editions from its language feeds, enriched with GDL posting years and country associations from the [source review](SOURCES.md#global-digital-library). The [Bloom adapter](../catalog/bloom.mjs) adds 1,955 English and Spanish editions with local WebP cover thumbnails. All four produce stable IDs, bibliographic fields and geographic associations. The registry validates inputs and selects the fields permitted in the public index.

The [edition selector](../catalog/editions.mjs) reduces the combined snapshots to 12,211 displayed books. It compares titles, authors, shared GDL works and interactive content IDs. Historical scans with generic titles can be different works from modern digital books. Selection prefers reviewed scans and books that open inside the reader. It keeps one copy in each available preferred language (English, Spanish, Russian), or one per other language if all three are absent. Regional tags count toward their base language. Multilingual scans keep their original tags.

A same-language duplicate ID resolves to its retained book in URLs and the bookmark list. The reader drops the old page number when redirecting because editions have different layouts. The raw snapshots remain intact for future imports and source review.

| Layer | Private reader | Static catalog |
| --- | --- | --- |
| Entry | `public/index.html` and `public/js/app.js` | `pages/index.html` and `pages/app.js` assembled into `dist/` |
| Catalog input | `GET /api/catalog` includes reader flags and cover references | Relative `catalog.json` with source links and image references |
| Story route | Scan reader, shared digital viewer or a source card | Page viewer over the globe or a source card |
| Persistence | Browser settings and bookmarks, shared PGlite cache | Browser settings, reading positions, bookmarks, localized headings and the last 50 page readings |

The catalog markup between the two markers in `public/index.html` is reused at build time. The renderer in `public/js/catalog.js` handles filters, dates, pagination, random selection and hash routing. The collection picker comes from the registry. Subcollections are the genres available within the selected collection. For Bloom, the subcollection menu groups reading levels, topics and formats, lists and bookshelves. The [filter function](../public/js/filters.js) calculates each menu’s counts with the other selections applied. Before pagination, the globe groups matching books by country and counts each book once per country. Choosing a country in the form or on the globe focuses its pin. Selecting it again clears only the country filter. A pin can represent an institution, setting or origin. Each geographic association retains its role. The renderer consumes WGS84 degrees and Natural Earth geometry.

## Shared page viewer

`public/js/viewer.js` shows a modal over the globe and uses `public/js/scan-page.js` for remote page URLs. Togda provides individual paths. ICDL uses numbered images. When an ICDL page count is unknown, a failed page turn preserves the last loaded scan and offers a retry and a link to the library. The URL and on-device position change only after a successful load. The viewer makes no requests to the private API.

Bloom uses the same viewer. Node and the local preview mark the document with `data-bloom-pages` to enable a relative, catalog-only endpoint. The server checks current public reading permissions, fetches the digital HTML for supported editions and extracts text, illustration references and credits with parse5. Page thumbnails, keyboard navigation, gestures, bookmarks, saved page and translation use the shared digital chapters. Each chapter keeps its original page index to preserve the source numbering.

Static builds write verified pages from `data/bloom-pages.json` to one JSON file per edition. Opening a book checks its current online visibility and license with Bloom before resolving the relative illustration filenames. The raw grid and upload folders stay out of the build.


Both entry points use the same dialog for GDL books. The build copies it from `public/index.html`. A numeric `h5p` value enables browser reading independently of the scan reader. On opening an edition, `public/js/gdl.js` loads the matching InteractiveBookSimple record, checks its ID and renders chapters from text and image blocks. No H5P scripts or HTML are inserted. Navigation cancels pending requests. A failed load leaves retry and source links available. GDL texts use the translation panel directly, keyed by edition, chapter and language, bypassing image OCR.

`public/js/book.js` renders bibliographic fields from the Togda and ICDL snapshots. It uses reviewed headings, available browser translation packs or MyMemory for the open book. The original credits and library link remain available in **About the book**. Page thumbnails use library images and never trigger OCR.

`public/js/translation.js` processes the visible page while the reader has translation enabled. It keeps up to 50 readings in local storage, keyed by scan URL and source language, with an in-memory fallback. Editing invalidates translations for that reading. Browser speech reads either the displayed translation or the current transcript in OCR-only mode. Page changes cancel pending work and stop browser speech. `public/js/editions.js` supplies reviewed readings for specific scans. Edits take precedence. `public/js/text.js` joins wrapped words and cleans translation output before display and speech. OCR uses line spacing, paragraph boundaries and dialogue markers to group prose. Translation preserves the paragraphs.

`pages/ocr.js` requests the selected JPEG through wsrv.nl, which caches the scan and returns a browser-readable image. The Pages build copies Tesseract.js 7 and its WebAssembly cores (Apache-2.0) with their licenses. The browser loads the worker and one core on demand and can cache the selected tessdata_fast 4.1.0 model from GitHub. `public/js/my-memory.js` splits text into UTF-8 queries and validates results for both readers. The viewer tries the browser Translator API before MyMemory. It opens the translator before OCR so the click can authorize a pack download.

## Private reading

`server/index.mjs` loads the shelf, opens PGlite, applies migrations and runs the curated import in a transaction. The database has one owner. The local base, online base and container volume are distinct. Restart after snapshot changes. Catalog imports preserve scan results and editorial corrections. Retire stale database records explicitly when removing editions.

`server/catalog.mjs` combines the curated ICDL database with Togda records for the smaller query API. Its detail lookup also resolves other ICDL editions through `server/navigation-reader.mjs`, which can fetch missing page manifests from the source. The reader uses the resulting page count, identifiers and URLs to display scans. Most scans and covers remain hosted by the libraries.

`server/scan-translation.mjs` looks up saved readings and deduplicates concurrent work. `scan_readings` stores OCR and word geometry. `literary_pages` stores translated fragments and revision state per book, source language, target language and page. The local workflow can use Ollama. Online mode requests consent before processing, uses Tesseract or OCR.space and uses browser translations when available, falling back to server translation. The hosted image excludes Ollama. Read-aloud uses the Node audio endpoint.

The container uses a single shared password for trusted readers. The public artifact is built separately from an explicit file list. Neither the private server nor the source repository is a static publish directory.

See [the API](API.md), [technical rules](INTEGRATIONS.md), [source notes](SOURCES.md) and [deployment guide](DEPLOYMENT.md).
