# Kids' Tales Atlas

Explore 4,851 children's books from the International Children’s Digital Library and Togda × MIRA. Spin the globe, search by title or author, or filter by country, language, genre and year.

## Run online

- **Public catalog** — In [GitHub Pages settings](https://github.com/lukinvadim101/kids_tales_atlas/settings/pages), select **GitHub Actions** as the source. [Run the Pages workflow](https://github.com/lukinvadim101/kids_tales_atlas/actions/workflows/pages.yml) on `main`. Once deployed, [open the catalog](https://lukinvadim101.github.io/kids_tales_atlas/). Select a cover to flip through scans over the globe. Use the arrows or swipe to turn pages.
- **Full reader** — For OCR, translation and read-aloud, choose **New → Blueprint** in [Render](https://dashboard.render.com/) and connect this repository. The [configuration](render.yaml) uses paid hosting. Sign in as `reader` with the generated `ATLAS_PASSWORD`.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run start:online
```

Open the [reader](http://127.0.0.1:4179/) or [OCR demo](http://127.0.0.1:4179/#story/online-fox). For OCR across the catalog, install Tesseract 5 and run `node scripts/setup-scan-ocr.mjs` once.

Use `npm run preview` to preview the static catalog and `npm run check` to run tests.

[Deployment](docs/DEPLOYMENT.md) · [Integrations](docs/INTEGRATIONS.md) · [Architecture](docs/ARCHITECTURE.md) · [Sources](docs/SOURCES.md)
