CREATE TABLE scan_readings (
  image_url text NOT NULL,
  source_choice text NOT NULL,
  language text NOT NULL,
  original text NOT NULL,
  translations jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (image_url, source_choice)
);
