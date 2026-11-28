ALTER TABLE curated_resources ADD COLUMN source_url TEXT;
ALTER TABLE curated_resources ADD COLUMN correction_id TEXT REFERENCES curated_resources(id);

CREATE TABLE curated_resource_history (
  resource_id TEXT NOT NULL REFERENCES curated_resources(id),
  version TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  PRIMARY KEY(resource_id, version)
);
CREATE TRIGGER curated_resource_record_history
AFTER UPDATE ON curated_resources
FOR EACH ROW WHEN OLD.updated_at <> NEW.updated_at
BEGIN
  INSERT INTO curated_resource_history(resource_id, version, recorded_by, snapshot)
  VALUES(OLD.id, OLD.updated_at, OLD.updated_by, json_object(
    'title', OLD.title, 'level', OLD.level, 'subject', OLD.subject,
    'year', OLD.year, 'session', OLD.session, 'category', OLD.category,
    'scheme', OLD.scheme, 'state', OLD.state, 'group_label', OLD.group_label,
    'chapter', OLD.chapter, 'applicability', OLD.applicability,
    'source_url', OLD.source_url, 'correction_id', OLD.correction_id,
    'paper_key', OLD.paper_key, 'paper_hash', OLD.paper_hash,
    'answer_key', OLD.answer_key, 'answer_hash', OLD.answer_hash
  ));
END;

CREATE TABLE curated_archive_coverage (
  level TEXT NOT NULL CHECK(level IN ('foundation','intermediate','final')),
  subject TEXT NOT NULL COLLATE NOCASE,
  year INTEGER NOT NULL CHECK(year BETWEEN 1900 AND 2200),
  session TEXT NOT NULL COLLATE NOCASE,
  category TEXT NOT NULL,
  scheme TEXT NOT NULL COLLATE NOCASE,
  kind TEXT NOT NULL CHECK(kind IN ('paper','answer')),
  status TEXT NOT NULL CHECK(status IN ('missing','awaiting_verification','never_issued','not_applicable')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(level,subject,year,session,category,scheme,kind)
);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0107','curated resource archive controls and revision history','curated-archive-controls');
