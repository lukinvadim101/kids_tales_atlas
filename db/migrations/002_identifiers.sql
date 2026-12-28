CREATE TABLE work_identifiers(
 scheme text NOT NULL, identifier text NOT NULL, work_id text NOT NULL REFERENCES works ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(scheme,identifier)
);
CREATE TABLE edition_identifiers(
 scheme text NOT NULL, identifier text NOT NULL, edition_id text NOT NULL REFERENCES editions ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(scheme,identifier)
);
ALTER TABLE texts ADD COLUMN translator_credit text;
