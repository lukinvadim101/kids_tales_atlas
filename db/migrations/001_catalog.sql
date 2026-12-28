CREATE TABLE sources (
 id text PRIMARY KEY, name text NOT NULL, source_type text, url text NOT NULL,
 access_method text, terms_url text, license text NOT NULL, attribution_requirements text, last_checked date NOT NULL
);
CREATE TABLE authors (
 id text PRIMARY KEY, name text NOT NULL, alternative_names text[], birth_date date, death_date date,
 nationality text, wikidata_id text UNIQUE, biography text, source_url text NOT NULL
);
CREATE TABLE genres (id text PRIMARY KEY, name text UNIQUE NOT NULL, parent_genre_id text REFERENCES genres, description text);
CREATE TABLE eras (
 id text PRIMARY KEY, name text UNIQUE NOT NULL, start_year int, end_year int,
 description text, dating_precision text NOT NULL, CHECK(start_year <= end_year)
);
CREATE TABLE places (
 id text PRIMARY KEY, name text NOT NULL, alternative_names text[], country text, region text,
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 geographic_type text NOT NULL DEFAULT 'representative point', wikidata_id text UNIQUE, source_url text NOT NULL
);
CREATE TABLE works (
 id text PRIMARY KEY, title text NOT NULL, original_title text, alternative_titles text[], summary text,
 work_type text NOT NULL, genre text REFERENCES genres NOT NULL, cultural_origin text,
 estimated_creation_period text REFERENCES eras, first_recorded_date text, first_publication_date text,
 original_language text, author_id text REFERENCES authors, atu_number text, wikidata_id text UNIQUE,
 source_url text NOT NULL, source_id text REFERENCES sources NOT NULL, source_identifier text NOT NULL,
 verification_status text NOT NULL, version_year int, year_evidence text, setting_era text REFERENCES eras,
 age_suitability text DEFAULT 'Unassessed', UNIQUE(source_id,source_identifier)
);
CREATE TABLE work_places (
 work_id text REFERENCES works ON DELETE CASCADE, place_id text REFERENCES places, role text NOT NULL
 CHECK(role IN ('origin','setting','literary tradition','collection region','author association')),
 evidence_url text NOT NULL, PRIMARY KEY(work_id,place_id,role)
);
CREATE INDEX work_places_location ON work_places(place_id,role);
CREATE TABLE editions (
 id text PRIMARY KEY, title text NOT NULL, publisher text, publication_year int, isbn text UNIQUE,
 cover_url text, source_url text NOT NULL UNIQUE, rights_status text NOT NULL
);
CREATE TABLE work_editions (
 work_id text REFERENCES works ON DELETE CASCADE, edition_id text REFERENCES editions,
 PRIMARY KEY(work_id,edition_id)
);
CREATE TABLE texts (
 id text PRIMARY KEY, work_id text NOT NULL REFERENCES works ON DELETE CASCADE, edition_id text REFERENCES editions,
 language text NOT NULL, title text NOT NULL, content text, source_url text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('Original','Literary version','Translation','Excerpt')), license text NOT NULL
);
CREATE INDEX text_work_language ON texts(work_id,language);
CREATE TABLE translations (
 id text PRIMARY KEY REFERENCES texts ON DELETE CASCADE, work_id text NOT NULL REFERENCES works ON DELETE CASCADE,
 language text NOT NULL, translated_title text NOT NULL, translator text, text_content_or_url text NOT NULL,
 source_url text NOT NULL, publication_date text, license text NOT NULL, availability_status text NOT NULL
);
CREATE TABLE media (
 id text PRIMARY KEY, work_id text NOT NULL REFERENCES works ON DELETE CASCADE, media_type text NOT NULL,
 title text NOT NULL, url text NOT NULL, creator text, license text NOT NULL, attribution text NOT NULL,
 language text, duration numeric, source_url text NOT NULL
);
CREATE TABLE motifs(id text PRIMARY KEY, name text NOT NULL, description text, atu_motif_reference text);
CREATE TABLE work_motifs(work_id text REFERENCES works, motif_id text REFERENCES motifs, PRIMARY KEY(work_id,motif_id));
CREATE TABLE work_relationships(
 id text PRIMARY KEY, work_id text REFERENCES works ON DELETE CASCADE, related_work_id text REFERENCES works,
 relationship_type text NOT NULL, description text, evidence_url text NOT NULL, CHECK(work_id<>related_work_id),
 UNIQUE(work_id,related_work_id,relationship_type)
);
CREATE TABLE rights (
 id text PRIMARY KEY, work_id text REFERENCES works ON DELETE CASCADE, translation_id text REFERENCES translations ON DELETE CASCADE,
 media_id text REFERENCES media ON DELETE CASCADE, edition_id text REFERENCES editions,
 jurisdiction text NOT NULL, rights_status text NOT NULL, license text NOT NULL,
 evidence_url text NOT NULL, verification_date date NOT NULL,
 CHECK(num_nonnulls(work_id,translation_id,media_id,edition_id)=1)
);
CREATE INDEX catalog_facets ON works(genre,estimated_creation_period);
CREATE INDEX rights_work ON rights(work_id);
DO $$ DECLARE t text; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> 'migrations' LOOP
 EXECUTE format('ALTER TABLE %I ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now()',t);
 END LOOP;
END $$;
CREATE VIEW catalog AS
 SELECT w.id,w.title,w.original_title,w.work_type,w.genre,w.estimated_creation_period AS era,
 w.setting_era,w.age_suitability,w.version_year,w.year_evidence,w.summary,w.cultural_origin,
 w.source_url,w.original_language,a.name AS author,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'country',p.country,'region',p.region,'latitude',p.latitude,'longitude',p.longitude,'role',wp.role) ORDER BY p.id)
 FROM work_places wp JOIN places p ON p.id=wp.place_id WHERE wp.work_id=w.id),'[]') AS places,
 ARRAY(SELECT DISTINCT language FROM texts WHERE work_id=w.id ORDER BY language) AS languages,
 (SELECT row_to_json(m) FROM media m WHERE m.work_id=w.id ORDER BY m.id LIMIT 1) AS image,
 ARRAY(SELECT DISTINCT media_type FROM media WHERE work_id=w.id) AS media_types,
 EXISTS(SELECT 1 FROM texts WHERE work_id=w.id AND content IS NOT NULL) AS readable
 FROM works w LEFT JOIN authors a ON a.id=w.author_id;
