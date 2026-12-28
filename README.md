# Kids' Tales Atlas

Explore 4,851 children's books from the International Children’s Digital Library and Togda × MIRA. Spin the globe, search by title or author, or filter by country, language, genre and year.

## Run online

[Open Kids' Tales Atlas](https://lukinvadim101.github.io/kids_tales_atlas/). Choose a cover and swipe or use the arrows to turn pages over the globe.

Select **Translate** and choose a target language or **OCR only**. With your consent, wsrv.nl fetches and caches the selected scan. OCR runs in your browser. Translation sends the text to MyMemory. You can correct the text and translate again.

[Publish updates from main](https://github.com/lukinvadim101/kids_tales_atlas/actions/workflows/pages.yml) with **Run workflow**. For read-aloud and shared corrections, see [private hosting](docs/DEPLOYMENT.md).

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run start:online
```

Open the [reader](http://127.0.0.1:4179/) or [OCR demo](http://127.0.0.1:4179/#story/online-fox). For OCR across the catalog, install Tesseract 5 and run `node scripts/setup-scan-ocr.mjs` once.

Use `npm run preview` to preview the static catalog and `npm run check` to run tests.

[Deployment](docs/DEPLOYMENT.md) · [Integrations](docs/INTEGRATIONS.md) · [Architecture](docs/ARCHITECTURE.md) · [Sources](docs/SOURCES.md)
