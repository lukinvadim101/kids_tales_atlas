CREATE SEQUENCE literary_edit_revision;

CREATE TABLE literary_pages (
  work_id text NOT NULL,
  source text NOT NULL,
  target text NOT NULL,
  page integer NOT NULL,
  fragments jsonb NOT NULL,
  memory jsonb NOT NULL,
  based_on bigint NOT NULL DEFAULT 0,
  edited_revision bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (work_id, source, target, page)
);
