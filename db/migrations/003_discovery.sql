-- Publishers' locations and original story origins are independent associations.
ALTER TABLE work_places DROP CONSTRAINT work_places_role_check;
ALTER TABLE work_places ADD CHECK (role IN
 ('origin','setting','literary tradition','collection region','author association','publication'));

CREATE TABLE external_readers (
 work_id text PRIMARY KEY REFERENCES works ON DELETE CASCADE,
 original_url text NOT NULL UNIQUE,
 edition_languages text[] NOT NULL CHECK (cardinality(edition_languages)>0),
 source_language_labels text[] NOT NULL,
 source_date text, contributors jsonb NOT NULL, cover_reference_url text,
 rights_notice text NOT NULL, checked_on date NOT NULL
);
CREATE TABLE discovery_facets (
 work_id text REFERENCES works ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN ('genre','format','character','color','shape','reality','theme','motif')),
 value text NOT NULL, evidence_url text NOT NULL,
 PRIMARY KEY(work_id,category,value)
);
CREATE INDEX discovery_facet_lookup ON discovery_facets(category,value);
