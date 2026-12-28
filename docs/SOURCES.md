# Sources and editorial method

The distributed seed is an offline research sample. Each reading is attached to its source edition. A tradition can span several communities and contemporary borders. A map point identifies the place named in an association, at the precision of that source.

## Texts, editions and rights

The ingestion scripts use Project Gutenberg's machine-readable catalog, individual RDF records and historical transcriptions from its mirror network. The stable public citation for an ebook is its numbered catalog entry. A heading inside an anthology identifies a particular literary version. A collector, translator or editor retains the role shown in the edition. The ebook release date, print publication date and date of an earlier oral tradition describe different events. [Catalog documentation](https://www.gutenberg.org/ebooks/offline_catalogs.html) · [Automated access](https://www.gutenberg.org/policy/robot_access.html) · [Mirror service](https://www.mirrorservice.org/sites/ftp.ibiblio.org/pub/docs/books/gutenberg/)

Each rights record contains its jurisdiction, evidence URL and date checked. The checker reads the rights declaration on the matching ebook in the RDF. The separate CC0 declaration in that file covers the catalog metadata. For example, ebook 35853 identifies Grace James's *Japanese Fairy Tales* and explicitly declares its US public-domain status. [Sample catalog entry](https://www.gutenberg.org/ebooks/35853) · [Sample rights evidence](https://www.gutenberg.org/cache/epub/35853/pg35853.rdf) · [Reuse and attribution guidance](https://www.gutenberg.org/policy/permission.html)

The rights snapshot refers to the specific historical versions used here. A new translation or recording can have a different rights holder. US determinations in Gutenberg's catalog apply to the US. Readers can inspect the edition's original credit and full terms through its catalog link. The museum-style display credits each reproduced illustration with its source edition and the creator when identified. [Project Gutenberg license](https://www.gutenberg.org/policy/license.html)

Refresh selected editions with Python 3. For example:

```sh
python3 scripts/rights.py 11 19778 55456 35853
```

The command merges verified IDs into `data/rights.json`. A failed or changed declaration removes the previous entry for that ID, logs the reason and exits with an error. Running the local application uses the checked-in snapshot.

## Map and geographic references

Natural Earth supplies 177 country features at 1:110 million scale. The atlas retains polygons, multipolygons and islands, country codes, Wikidata IDs and the source's label positions. Longitude and latitude are in degrees in WGS84. A country label point is an approximate location for a country-level association. Modern outlines provide orientation. The story record describes how it relates to the place. The distribution keeps a trimmed, coordinate-rounded GeoJSON copy and a separate registry of places. Tom Patterson, Nathaniel Vaughn Kelso and the Natural Earth contributors released the mapping data into the public domain. [Source revision](https://github.com/nvkelso/natural-earth-vector/blob/9380cca83db5f9aef52d5e762765100745f84b27/geojson/ne_110m_admin_0_countries.geojson) · [Terms of use](https://www.naturalearthdata.com/about/terms-of-use/)

Wikidata supplies the supplementary coordinates for England, Hawaiʻi, Baghdad, Basra and Missouri. A successful SPARQL request on December 9, 2026 returned the coordinate-location statement (P625) for each of the five exact QIDs. The country QIDs come from Natural Earth. Geographic identity is keyed by an identifier. Literature associated with Hawaiʻi, for example, can retain its island-region association within the United States. Wikidata structured statements are CC0. [Query service](https://query.wikidata.org/) · [Licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)

Rebuild the map and place registry from the pinned, checksum-verified dataset:

```sh
python3 scripts/geography.py --wikidata
```

For an offline rebuild, supply the same upstream GeoJSON file with `--input <path>` and omit `--wikidata` to use the recorded five supplementary coordinates. The ingestion script checks coordinate bounds and duplicate identifiers before saving.

## Тогда × МИРА

The [children’s collection](https://www.togdazine.ru/rubric/15) contributes 382 article links and a Russian-language catalog. The public build uses bibliographic facts, article links and references to the collection’s own cover and page images. The Suzdal association identifies the institution. The private reader resolves images at the original site. Review permission for metadata reuse before bulk publication, and handle any additional use separately.

## Other collections reviewed

- UNESCO offers annual structured data from its *Dive into Intangible Cultural Heritage* project. Inscription, identification of a community and a right to reproduce its photographs represent separate claims. The seed uses the cited literary editions for its texts and art. [Dive data](https://ich.unesco.org/en/open-access-to-dive-data-01218) · [Media-use guidance](https://ich.unesco.org/en/press-resources-01393)
- Open Library offers discovery APIs and monthly dumps. It recommends its dumps for bulk metadata and expects a descriptive user agent for API clients. Its catalog can support future edition matching. A searchable edition or cover does not itself provide a license to redistribute a scan. [Developer guidance](https://openlibrary.org/developers/api) · [Data licensing](https://openlibrary.org/developers/licensing)
- The International Children's Digital Library runs a static reading service. The foundation describes its books as licensed for personal reading and says it lacks rights to permit redistribution. The atlas imports a selection of bibliographic facts and catalog categories. The atlas reader displays scans from the ICDL image URLs. Scans, illustrations and narration rights remain with the source and its licensors. [ICDL foundation notice](https://www.childrenslibrary.org/)
- Wikimedia Commons carries file-specific author credits and licenses. The current gallery draws its art directly from the cited historical editions. Future Commons imports need to capture the individual file description, creator, license and any required attribution. [Commons reuse guide](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)

Historical English-language collections reflect the choices of their compilers and the period in which they appeared. A date on a printed retelling dates that version. Missing information about an earlier telling, its language or its origins stays unknown.

Natural Earth II at 1:50 million supplies the shaded relief and bathymetry. The distribution resamples the equirectangular raster and maps it to the atlas palette. [Raster source](https://naturalearth.s3.amazonaws.com/50m_raster/NE2_50M_SR_W.zip) · [Natural Earth public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/)

The Green Willow plate is from Warwick Goble’s illustrations for Grace James’s 1910 book. The source scan, plate caption and publication evidence are linked in its record. [Cornell copy on Internet Archive](https://archive.org/details/cu31924023266855/page/n21/mode/1up) · [Metropolitan Museum of Art catalog](https://www.metmuseum.org/art/collection/search/352142)

Audio Tale checks edition clearance before sending passages to Google Translate for audio export.

The ICDL sample contains 44 cataloged editions across 16 edition languages and 16 publishing countries. The separate language index preserves the source’s multilingual groupings and counts. A publication place is an edition-level geographic association. Each character, color, format, shape and other classification carries its catalog evidence. The book index supplies the page count. [ICDL catalog](https://www.childrenslibrary.org/) · [Language index](https://www.childrenslibrary.org/library/books_by_language.html)

Run `python3 scripts/icdl.py` to rebuild the selected catalog records. For a fresh upstream check use a new `--cache` directory. Run `node scripts/reference-lookups.mjs` to refresh exact-ID Open Library and Wikimedia Commons references.
