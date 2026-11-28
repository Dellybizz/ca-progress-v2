CREATE TABLE curated_resources (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL CHECK(level IN ('foundation','intermediate','final')),
  subject TEXT NOT NULL COLLATE NOCASE,
  group_label TEXT NOT NULL DEFAULT '',
  chapter TEXT NOT NULL DEFAULT '',
  year INTEGER NOT NULL CHECK(year BETWEEN 1900 AND 2200),
  session TEXT NOT NULL COLLATE NOCASE,
  category TEXT NOT NULL,
  scheme TEXT NOT NULL COLLATE NOCASE,
  applicability TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL COLLATE NOCASE,
  state TEXT NOT NULL CHECK(state IN ('draft','published','archived')),
  paper_key TEXT NOT NULL,
  paper_hash TEXT NOT NULL,
  answer_key TEXT,
  answer_hash TEXT,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(level,subject,year,session,category,scheme,title),
  UNIQUE(paper_hash)
);
CREATE INDEX curated_resources_browse ON curated_resources(state,level,category,year DESC,subject);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0099','manually published resource library','curated-resource-library');
