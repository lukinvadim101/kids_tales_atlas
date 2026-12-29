# Deploy Kids' Tales Atlas

## Choose what readers see

| | Private reader on Render | Public catalog on GitHub Pages |
| --- | --- | --- |
| Open a book | Integrated scan reader | Page viewer over the globe, with a link to the library |
| OCR and translation | Server OCR and online translation | On-device OCR and online translation while the panel is open |
| Read-aloud and corrections | Online audio and shared edits | Browser voices and device-local edits |
| Sign-in | One shared household password | None in the app |
| Hosting | One paid Docker service and persistent disk | Static files in `dist/` |
| Updates | Push to the linked branch and pass CI | Manually run the Pages workflow |

Both use the same 12,211-book index, subcollections, filters, globe, random selection and on-device bookmarks. Both open Bloom editions in the shared atlas reader with local cover thumbnails. Both require a network connection to open a Bloom book. Both versions use the browser viewer for GDL books, loading text and illustrations from content.digitallibrary.io. GDL edits and speech stay in the browser. The full reader uses Node to protect credentials, run Tesseract and save work in PGlite. Your computer can be off after deployment.

## First release of the full reader

1. Use a **private GitHub repository** for this project. The source tree contains research snapshots, sample scans and translations outside the public export. Verify `git status --ignored --short` excludes `.env.online`, `.local/`, `node_modules/` and `dist/`. Push the committed `main` branch to an empty private repository. With an authenticated GitHub CLI, `gh repo create kids_tales_atlas --private --source=. --remote=origin --push` creates and uploads it. Skip creation if a remote already exists.
2. Wait for the **Checks** workflow to pass. It tests both builds, starts a container with temporary credentials and transcribes the supplied fox image without an external OCR account.
3. In the [Render dashboard](https://dashboard.render.com/), select **New → Blueprint**, connect that repository and choose `main`. Review [render.yaml](../render.yaml) and the quoted cost before applying. It provisions a paid Standard service and 1 GB [persistent disk](https://render.com/docs/disks). Keep one instance. PGlite locks its directory exclusively.
4. Open the service's HTTPS URL. The username is `reader`. Retrieve the generated `ATLAS_PASSWORD` in the service's Environment settings and save it in a password manager. Anyone with this password can read and change shared translations and consume quotas. Rotate it if access changes. For a personal domain, set a subdomain such as `books.example.org` in [Custom Domains](https://render.com/docs/custom-domains) and follow the displayed DNS instructions. The reader expects the root of its hostname.
5. Check `/healthz` for `{"ok":true}`. In a private browser window verify the homepage prompts for sign-in. Visit `/#story/online-fox`, select English as the target and enable parallel reading. After consent the text should begin “The little fox found a red apple.” Choose another target to test online translation. Check a bookmark and reload. Visit one book from each library and check the viewer. For Bloom, try `#story/bloom-0Nd19U6Opf?page=2`, open thumbnails and turn the page.

### Configuration and data

- The image sets `ATLAS_HOSTED=1` and `ATLAS_ONLINE=1`, listens on the provider's `PORT` and refuses to start without a password of at least 16 characters. Serve it over HTTPS. Only `/healthz` is anonymous. A shared sign-in suits trusted readers. Public multi-user editing would need separate accounts, permissions and usage limits.
- Tesseract and its language files are installed during the image build. No OCR key is required. An optional `OCR_SPACE_API_KEY` in the host's environment enables OCR.space for eligible scans up to 1 MiB. Leave `ATLAS_TRANSLATION_MODEL` unset. The image has no Ollama. The reader tries Chrome translation first and falls back to MyMemory. Pairs that need the local model, including Dari, Rarotongan and Malay in Jawi, need browser support for hosted translation. Audio uses Google Translate. Check permission before sharing material with providers. Availability and quotas vary.
- The mounted disk stores `/data/atlas/catalog` and its lock. A new service starts with a fresh database. Neither local edits nor credentials are uploaded. Bookmarks and reading positions belong to each browser and origin. Monitor disk use, back up the stopped database before migrations, and test recovery on a copy. Redeploys with a disk can interrupt reading.
- Subsequent pushes use [Render checksPass](https://render.com/docs/blueprint-spec#autodeploytrigger). To roll back, redeploy the last compatible commit. If the schema changed incompatibly, restore its matching backup first. Recheck health, authentication and a saved page.

### Local container verification

With Docker installed, set `ATLAS_PASSWORD` in your shell and run the following from the project root.

```sh
docker build -t tales-reader .
docker run --rm -p 127.0.0.1:10000:10000 -e ATLAS_PASSWORD -v tales-data:/data tales-reader
```

Open [the test reader](http://127.0.0.1:10000/#story/online-fox). Use plain HTTP only on loopback. The named volume survives restarts. The build needs the Debian and npm registries and the pinned Tesseract data on GitHub.

## Optional public catalog

1. Run `npm ci --ignore-scripts`, `npm run check:public` and `npm run preview` with Node 24. Open [the subpath preview](http://127.0.0.1:4180/kids_tales_atlas/). The static build reads local snapshots and copies Tesseract.js from installed packages. It needs no database, credentials or network calls. It replaces the generated `dist/` directory.
2. Review catalog metadata reuse, source credits and a corrections contact before publication. Follow [source notes](SOURCES.md) for [ICDL](https://www.childrenslibrary.org/), [Тогда × МИРА](https://www.togdazine.ru/rubric/15) and [Global Digital Library](https://digitallibrary.io/about/license/). The export includes bibliographic fields, links and image references. The browser loads covers and pages from the libraries. The artifact omits the images themselves, copied summaries, private reader code, user edits and audio. Review the localized headings and any proofread passages in `public/js/editions.js` before publishing.
3. If the repository plan supports [Pages from a private repository](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), choose **Settings → Pages → Source → GitHub Actions**. Then select **Actions → Publish catalog to GitHub Pages → Run workflow** on `main`. Only `dist/` is uploaded. The resulting site may be public even with private source code. If private-repository Pages is unavailable, publish only the contents of `dist/` from a separate public repository. Keep the full source private.
4. Test the workflow URL on mobile and desktop. Check the three locales, globe, subcollections, filters, page navigation, random selection, bookmarks, refresh and direct links such as `#story/togda-11430`. For Bloom, check that `#story/bloom-06nwrRWgZq?page=2` shows a Spanish page and that thumbnails and footer arrows turn pages. For GDL, check `#story/gdl-1604` and verify that book data and images load from content.digitallibrary.io. Check hover, tap, pinch, keyboard and swipe controls, close the viewer and confirm the shelf position is restored. Check the network panel for missing assets or private API requests.
   - Use a permitted test page. Opening a book may translate public credits through MyMemory. Selecting **Translate** enables processing for the visible scan until the panel closes. Confirm **OCR only** requests the selected scan via wsrv.nl and runs Tesseract in the browser without sending the page text to MyMemory. The first use downloads the language model from GitHub.
   - Edit the recognized text, then click **Translate text** or change the target to translate the edit. Try **Read aloud** and reload to verify local storage. A failed translation should preserve the transcription. Language support, quotas, network access and browser memory can limit processing.
5. To remove a record, exclude it from its adapter or snapshot, adjust the expected counts, rerun checks and publish again. For rollback revert the faulty change on `main` and run the workflow again. Preserve previous removals.
