# Kids' Tales Atlas

Explore 12,211 editions from the International Children’s Digital Library, Togda × MIRA, the Global Digital Library and Bloom Library. Choose a collection and subcollection, then filter by country, language and year. Globe pins show matching book counts. Select a pin to filter by country and select it again to clear that filter.

Country, language and subcollection menus show only choices with matching books and update their counts as you filter. **Reset filters** clears all selections and returns to the first page of the full catalog. Each work keeps one edition per language. If a work is available in English, Spanish or Russian, only those versions appear. Works without any of the three keep their other languages. Multilingual scans stay together. Older links to duplicate editions open the retained copy in the same language.

ICDL subcollections use the original genre names from each edition. Drag across the publication chart to choose a period, or adjust the handles with the arrow keys. Hover over a year for its book count. Each book counts once in the selected total, even when its publication date spans several years. **All years** includes undated books.

## Run online

[Open Kids' Tales Atlas](https://lukinvadim101.github.io/kids_tales_atlas/). Choose a cover and swipe or use the arrows to turn pages over the globe.

Choose **Bloom Library** for 1,707 English and 247 Spanish books. Narrow the results by subcollection, country, language and upload year. Choose a cover to open the atlas reader with page previews, selectable text, bookmarks and translation. The original edition is linked under **About the book**. An internet connection is needed to check availability and load illustrations. The collection excludes Bible stories, repeat editions within each language and books that require an external player.

Choose **Global Digital Library** to browse 6,025 editions by country, year, reading level, topic or language. Pick a country on the globe or in the menu, then click a year to see that year’s books. Drag the timeline to select a range. Years show when each edition appeared on GDL. Cards explain the country connection, and **Unknown country** includes editions without a documented association. Open a book to read illustrated pages with selectable text, or use the library link for a source-only edition. To hear the original, choose **Original** in the translation panel and select **Read aloud**.

Click the page number for thumbnails. Hover, tap or pinch to zoom. Find the library link in **About the book**. Choose a language or **OCR only**, then select **Translate**. Close the panel to stop automatic processing as you turn pages.

**Read aloud** reads the translation or the recognized original at a gentle pace. Use the sliders icon beside it to change the speed or choose a voice for each language. Available voices vary by device.

OCR runs in your browser using scans cached by wsrv.nl. The browser viewer uses Chrome’s built-in translator for supported language pairs. The first translation may download a language pack. Headings use installed packs. [MyMemory](https://mymemory.translated.net/) handles fallback requests. Your browser stores recent readings and edits on this device.

[Publish updates from main](https://github.com/lukinvadim101/kids_tales_atlas/actions/workflows/pages.yml) with **Run workflow**. For shared corrections, see [private hosting](docs/DEPLOYMENT.md).

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run start:online
```

Open the [reader](http://127.0.0.1:4179/) or [OCR demo](http://127.0.0.1:4179/#story/online-fox). For OCR across the catalog, install Tesseract 5 and run `node scripts/setup-scan-ocr.mjs` once.

Use `npm run preview` to try the [Bloom reader](http://127.0.0.1:4180/kids_tales_atlas/#story/bloom-0Nd19U6Opf?page=2) or [scan viewer](http://127.0.0.1:4180/kids_tales_atlas/#story/togda-2275?page=3) and `npm run check` to run tests.

[Deployment](docs/DEPLOYMENT.md) · [Integrations](docs/INTEGRATIONS.md) · [Architecture](docs/ARCHITECTURE.md) · [Sources](docs/SOURCES.md)
