# Technical rules for integrations

## Add a library

1. Document its source, snapshot method, update date, license or permission evidence and attribution in [SOURCES.md](SOURCES.md). Review catalog publication, covers, scans, processing, translation and audio separately. Start with links only. Record restrictions and removals.
2. Add a versioned snapshot and a module in `catalog/`. Keep downloads and parsing of live sites in a separate maintenance script. The adapter must be deterministic and work offline. Register it once in `libraries` in [catalog/index.mjs](../catalog/index.mjs). Include new snapshot files in the Docker context. The source picker, search, map, cards and filters derive from this registry.
3. Implement the following shape. The example is illustrative. Store no credentials or user state in a snapshot.

```js
export const example = {
  id: "example",
  name: "Example Library",
  origin: "https://books.example.org",
  async load(read) {
    const rows = await read("data/example.json");
    return rows.map(row => ({
      key: row.id,
      url: new URL("/editions/" + row.id, this.origin).href,
      title: row.title,
      author: row.creator ?? "",
      languages: row.languages ?? [],
      genres: row.genres ?? [],
      yearFrom: row.year ?? null,
      yearTo: row.year ?? null,
      pages: row.pageCount ?? null,
      places: [],
    }));
  },
};
```

- Use a permanent lowercase alphanumeric library ID beginning with a letter, and a stable string key containing letters, digits, underscores or hyphens. IDs become `library-key`. Changing them breaks bookmarks, deep links and saved work. Enrich an existing edition in place.
- Supply the canonical HTTPS landing page on the exact approved origin. Reject duplicates, credentials, fragments and queries. Keep original titles and creator credits. Languages are BCP 47 tags, genres are strings, years are ordered integers and page counts are positive integers. Unknown lists are empty. Unknown scalar measurements are null. Never invent dates or locations.
- Each place needs a country, a role and numeric WGS84 latitude and longitude. Distinguish publication, setting, origin and institutional location. Display the role to readers. Add translations for new UI strings and terms in all three locales.
- The public projection in `catalog/index.mjs` is an allowlist. Never spread source objects into it. Render source text with DOM text nodes or the existing escape helper. Limit catalog browsing to approved library images. The viewer can localize public credits for the open book. Use relative asset paths and hash navigation so project subpaths work.

## Enable reading only when supported

Leave `reader` and `preview` absent for a new library. Both builds will show its source card. To support public page turns, review image permissions, set `preview: true`, validate the cover and page paths, implement page URL construction in `public/js/scan-page.js` and allow the exact HTTPS image origin in `pages/index.html`. Verify a broken image leaves the original source link usable. Never bundle remote scans in the static artifact.

For Pages OCR, review permission for third-party scan caching separately. Only then add the exact origin and supported paths to `pages/ocr.js` and test rejected URLs in `scripts/check-public.mjs`. Require an explicit action to enable translation mode. Process only the visible page, keep OCR-only mode independent of page translation and cancel work on navigation. Use only keyless services in Pages and list their exact origins in the content security policy.

For an approved reader, implement story lookup in `server/catalog.mjs`, define page URLs in `public/js/scan-page.js` and review the permitted sources in `server/scan-translation.mjs`. Validate page bounds, origins, file types, source languages and edition permissions before enabling `reader: true`. Only the Node catalog may enable the full reader. Verify fallback behavior if the library is unreachable.

## Add a service or package

- Keep authenticated provider calls and credentials on the server. Isolate keyless providers in dedicated modules with response validation. Expose the smallest normalized result to the reader. OCR returns the language, original text and optional word boxes in image pixels. Translation preserves source boundaries. Keep database access and caching separate from the provider.
- Use explicit endpoints, timeouts, size limits and errors for unsupported input, quotas and outages. Document third-party data flows and keep scan processing user-initiated. Never prefetch neighboring pages for processing. Avoid logging credentials, personal data, queries or book text. Never put provider keys in browser code, Git, Docker layers or Pages artifacts.
- Save corrections ahead of generated results. Keep work, source language, target and page identities distinct. Add ordered migrations for schema changes. Document cache invalidation and recovery for provider changes.
- Prefer built-in APIs for simple needs. For a new dependency document its purpose, license, runtime and deployment impact. Update the lockfile, isolate imports in the consuming module and test with a clean install. Browser modules are native ES modules. The Pages build has no package resolver.

## Before merging

Run `npm ci` and `npm run check`. Add fixtures for missing and malformed fields, duplicate IDs and links, unexpected origins and denied capabilities. Update expected source counts intentionally. Test provider success and failure with mocks. Live tests require a permitted fixture and explicit invocation. Check the rendered catalog under a repository subpath, the authenticated reader, and container startup. Update deployment notes for new environment variables, volume paths and external services.
