CREATE TABLE question_versions (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  state TEXT NOT NULL CHECK(state IN ('draft','published')),
  resource_id TEXT REFERENCES curated_resources(id),
  source_page INTEGER CHECK(source_page > 0),
  source_number TEXT,
  source_paper_key TEXT,
  level TEXT NOT NULL CHECK(level IN ('foundation','intermediate','final')),
  subject TEXT NOT NULL,
  chapter TEXT NOT NULL,
  scheme TEXT NOT NULL,
  applicability TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK(difficulty IN ('introductory','standard','advanced')),
  title TEXT NOT NULL,
  marks_half INTEGER NOT NULL CHECK(marks_half BETWEEN 1 AND 400),
  content TEXT NOT NULL CHECK(json_valid(content)),
  actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  published_at TEXT,
  PRIMARY KEY(question_id,revision)
);
CREATE INDEX question_versions_chapter ON question_versions(state,level,subject,chapter);
CREATE TRIGGER question_versions_immutable_update BEFORE UPDATE ON question_versions
WHEN OLD.state='published' BEGIN SELECT RAISE(ABORT,'Published question versions are immutable'); END;
CREATE TRIGGER question_versions_immutable_delete BEFORE DELETE ON question_versions
WHEN OLD.state='published' BEGIN SELECT RAISE(ABORT,'Published question versions are immutable'); END;
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0100','central question bank','question-bank-phase-2');
