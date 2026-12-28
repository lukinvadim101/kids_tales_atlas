# Kids' Tales Atlas

Explore 4,851 children's books from the International Children’s Digital Library and Togda × MIRA. Choose a collection and subcollection, then filter by country, language and year. Globe pins show matching book counts. Select a pin to filter by country and select it again to clear that filter.

## Run online

[Open Kids' Tales Atlas](https://lukinvadim101.github.io/kids_tales_atlas/). Choose a cover and swipe or use the arrows to turn pages over the globe.

Click the page number for thumbnails. Hover, tap or pinch to zoom. Find the library link in **About the book**. Choose a language or **OCR only**, then select **Translate**. Close the panel to stop automatic processing as you turn pages.

**Read aloud** reads the translation or the recognized original at a gentle pace. Use the sliders icon beside it to change the speed or choose a voice for each language. Available voices vary by device.

OCR runs in your browser using scans cached by wsrv.nl. [MyMemory](https://mymemory.translated.net/) translates headings and page text. Your browser stores recent readings and edits on this device.

[Publish updates from main](https://github.com/lukinvadim101/kids_tales_atlas/actions/workflows/pages.yml) with **Run workflow**. For shared corrections, see [private hosting](docs/DEPLOYMENT.md).

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run start:online
```

Open the [reader](http://127.0.0.1:4179/) or [OCR demo](http://127.0.0.1:4179/#story/online-fox). For OCR across the catalog, install Tesseract 5 and run `node scripts/setup-scan-ocr.mjs` once.

Use `npm run preview` to open the [static reader](http://127.0.0.1:4180/kids_tales_atlas/#story/togda-2275?page=3) and `npm run check` to run tests.

[Deployment](docs/DEPLOYMENT.md) · [Integrations](docs/INTEGRATIONS.md) · [Architecture](docs/ARCHITECTURE.md) · [Sources](docs/SOURCES.md)
