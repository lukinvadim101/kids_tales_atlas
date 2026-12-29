# Node reader API

Use `npm start` on port 4178 or `npm run start:online` on 4179. Local modes listen on loopback. In hosted mode every path except `GET /healthz` requires HTTP Basic authentication over HTTPS. GitHub Pages uses a relative `catalog.json` and has no API.

| Request | Result |
| --- | --- |
| GET /healthz | HTTP 200 after startup and database initialization |
| GET /api/catalog | Deduplicated browser shelf with sources, books, same-language ID aliases, reader capabilities and a localization flag |
| GET /bloom/{id}.json | On-demand reading data for a cataloged Bloom ID, including native chapters and the optional player folder. Unknown IDs return 404 and unavailable editions return 403. Responses use private, no-store caching. |
| GET /api/stories | Filtered subset of 44 curated ICDL records and 382 Togda entries |
| GET /api/stories/{id} | Reader detail including edition, credits and available page metadata. Other ICDL books resolve on demand. Unknown IDs return 404. |
| GET /api/places | Geographic groups for the filtered subset with a deduplicated array of work IDs |
| GET /api/sources/icdl | Selected record count and source language index |
| GET /api/eras | Editorial periods |
| GET /api/catalog-labels | Up to eight repeated `id` parameters and `lang` set to ru, en or es. Localized via Ollama in local mode. Online mode uses original labels. |

The smaller list and places endpoints combine filters with AND. Empty values are ignored. See [filter.mjs](../server/filter.mjs) for the full predicates. The browser filters the complete shelf separately.

```sh
curl 'http://127.0.0.1:4178/api/stories?source=icdl&country=Kenya&language=sw'
curl 'http://127.0.0.1:4178/api/places?source=togda'
curl 'http://127.0.0.1:4178/api/stories/icdl-semcarn_00330003'
```

## Processing and playback

`GET /api/scan-translation` checks the cache. Supply `work`, one-based `page`, `source` and `target`. For paragraph output add `literary=1&fragments=1`. A POST with `X-Atlas-Reader: 1` can process a missing reading. Online processing also requires `X-Atlas-Online: 1` after consent. The header records a UI choice and does not authenticate the caller. Corrections use `edit=1` and JSON containing `index`, `text` and `before`. A stale correction returns 409. In online mode the reader can request OCR with `transcribe=1`, then POST `literary=1&browser=1` with the unchanged `original` and one string per paragraph in `translations`. The server checks the source, derives highlights and preserves saved corrections.

`GET /api/audio/passage` accepts `q` of up to 180 characters and a `tl` language. Playback sends the text to Google Translate. The legacy WAV export requires a separately cleared local text and ffmpeg. The active libraries have no WAV export capability.
