# Architecture

## One catalog, two entry points

The [library registry](../catalog/index.mjs) loads offline snapshots through one adapter per library. The ICDL adapter enriches 4,469 navigation records with 44 curated editions. The Togda adapter supplies 382 entries. Both produce stable IDs, bibliographic fields and geographic associations. The registry validates inputs and selects the fields permitted in the public index.

| Layer | Private reader | Static catalog |
| --- | --- | --- |
| Entry | `public/index.html` and `public/js/app.js` | `pages/index.html` and `pages/app.js` assembled into `dist/` |
| Catalog input | `GET /api/catalog` includes reader flags and cover references | Relative `catalog.json` with source links and image references |
| Story route | Reader lookup for enabled editions, otherwise a source card | Page viewer over the globe or a source card for link-only collections |
| Persistence | Browser settings and bookmarks, shared PGlite cache | Browser settings, reading positions and bookmarks |

The catalog markup between the two markers in `public/index.html` is reused at build time. The renderer in `public/js/catalog.js` handles search, filters, dates, pagination, random selection and hash routing. The source picker comes from the registry. The globe groups all catalog records by associated country. Selecting a marker updates the country filter. A pin can represent an institution, setting or origin. Each geographic association retains its role. The renderer consumes WGS84 degrees and Natural Earth geometry.

## Pages viewer

`pages/app.js` shows a modal over the globe and uses `public/js/scan-page.js` for remote page URLs. Togda provides individual paths. ICDL uses numbered images. When an ICDL page count is unknown, a failed page turn preserves the last loaded scan and offers a retry and a link to the library. The URL and on-device position change only after a successful load. The viewer makes no requests to the private API.

`pages/translation.js` handles per-page consent, cancellation and editing. It keeps up to 50 readings in tab memory, keyed by scan URL and source language. Editing invalidates translations for that reading. Page changes cancel pending work.

`pages/ocr.js` requests the selected JPEG through wsrv.nl, which caches the scan and returns a browser-readable image. The Pages build copies Tesseract.js 7 and its WebAssembly cores (Apache-2.0) with their licenses. The browser loads the worker and one core on demand and can cache the selected tessdata_fast 4.1.0 model from GitHub. `public/js/my-memory.js` splits text into UTF-8 queries and validates results for both readers. Only the private reader has a local model fallback.

## Private reading

`server/index.mjs` loads the shelf, opens PGlite, applies migrations and runs the curated import in a transaction. The database has one owner. The local base, online base and container volume are distinct. Restart after snapshot changes. Catalog imports preserve scan results and editorial corrections. Retire stale database records explicitly when removing editions.

`server/catalog.mjs` combines the curated ICDL database with Togda records for the smaller query API. Its detail lookup also resolves other ICDL editions through `server/navigation-reader.mjs`, which can fetch missing page manifests from the source. The reader uses the resulting page count, identifiers and URLs to display scans. Most scans and covers remain hosted by the libraries.

`server/scan-translation.mjs` looks up saved readings and deduplicates concurrent work. `scan_readings` stores OCR and word geometry. `literary_pages` stores translated fragments and revision state per book, source language, target language and page. The local workflow can use Ollama. Online mode requests consent before processing, uses Tesseract or OCR.space and translates through MyMemory. The hosted image excludes Ollama. Read-aloud uses the Node audio endpoint.

The container uses a single shared password for trusted readers. The public artifact is built separately from an explicit file list. Neither the private server nor the source repository is a static publish directory.

See [the API](API.md), [technical rules](INTEGRATIONS.md), [source notes](SOURCES.md) and [deployment guide](DEPLOYMENT.md).
