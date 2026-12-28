ALTER TABLE scan_readings ADD COLUMN layout jsonb;
ALTER TABLE scan_readings ADD COLUMN matches jsonb NOT NULL DEFAULT '{}';
