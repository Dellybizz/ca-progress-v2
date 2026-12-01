-- Extend the shared question and answer identities without rewriting legacy rows.
CREATE TABLE cp_question_bank_versions (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  format TEXT NOT NULL CHECK(format IN ('mcq','case-mcq','descriptive','practical','legal-case','multi-part','true-false','table')),
  marks_half INTEGER CHECK(marks_half BETWEEN 0 AND 400),
  taxonomy_revision_id TEXT NOT NULL,
  chapter_node_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
  reviewer_id TEXT,
  review_evidence TEXT,
  PRIMARY KEY(question_id,revision),
  FOREIGN KEY(question_id,revision) REFERENCES question_versions(question_id,revision),
  FOREIGN KEY(taxonomy_revision_id,chapter_node_id) REFERENCES cp_taxonomy_memberships(revision_id,node_id),
  CHECK((reviewer_id IS NULL)=(review_evidence IS NULL))
);
CREATE TABLE cp_question_bank_parts (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  part_key TEXT NOT NULL,
  format TEXT NOT NULL CHECK(format IN ('mcq','case-mcq','descriptive','practical','legal-case','multi-part','true-false','table')),
  independent INTEGER NOT NULL CHECK(independent IN (0,1)),
  PRIMARY KEY(question_id,revision,part_key),
  FOREIGN KEY(question_id,revision,part_key) REFERENCES cp_question_parts(question_id,revision,part_key)
);

CREATE TABLE cp_answer_provenance (
  answer_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_answer_versions(id),
  origin TEXT NOT NULL CHECK(origin IN ('official-reference','official','ca-progress','ai-draft')),
  source_page INTEGER CHECK(source_page>0),
  original_number TEXT,
  reviewer_id TEXT,
  review_evidence TEXT,
  CHECK((reviewer_id IS NULL)=(review_evidence IS NULL)),
  CHECK(origin NOT IN ('official-reference','official') OR (source_page IS NOT NULL AND original_number IS NOT NULL))
);

CREATE TABLE cp_occurrence_verifications (
  occurrence_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_question_occurrences(id),
  reviewer_id TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
  fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
  verified_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER cp_qbank_publish_guard BEFORE UPDATE OF state ON question_versions
WHEN NEW.state='published' AND EXISTS(SELECT 1 FROM cp_question_bank_versions b WHERE
  (b.question_id,b.revision)=(NEW.question_id,NEW.revision) AND
  (b.reviewer_id IS NULL OR NOT EXISTS(SELECT 1 FROM cp_question_bank_parts p WHERE
    (p.question_id,p.revision)=(b.question_id,b.revision))))
BEGIN SELECT RAISE(ABORT,'Question requires academic review and structured parts'); END;

CREATE TRIGGER cp_qbank_version_keep BEFORE UPDATE ON cp_question_bank_versions
WHEN EXISTS(SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(OLD.question_id,OLD.revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question metadata is immutable'); END;

CREATE TRIGGER cp_qbank_answer_publish_guard BEFORE UPDATE OF state ON cp_answer_versions
WHEN NEW.state='published' AND EXISTS(SELECT 1 FROM cp_answer_provenance p WHERE p.answer_id=NEW.id
 AND (p.origin='ai-draft' OR p.reviewer_id IS NULL))
BEGIN SELECT RAISE(ABORT,'Answer requires academic review and eligible provenance'); END;

CREATE TRIGGER cp_qbank_answer_provenance_keep BEFORE UPDATE ON cp_answer_provenance
WHEN EXISTS(SELECT 1 FROM cp_answer_versions a WHERE a.id=OLD.answer_id AND a.state='published')
BEGIN SELECT RAISE(ABORT,'Published answer provenance is immutable'); END;

CREATE TRIGGER cp_qbank_version_insert BEFORE INSERT ON cp_question_bank_versions
WHEN EXISTS(SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(NEW.question_id,NEW.revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

CREATE TRIGGER cp_qbank_version_delete BEFORE DELETE ON cp_question_bank_versions
WHEN EXISTS(SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(OLD.question_id,OLD.revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

CREATE TRIGGER cp_qbank_part_insert BEFORE INSERT ON cp_question_bank_parts
WHEN EXISTS(SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(NEW.question_id,NEW.revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

CREATE TRIGGER cp_qbank_part_delete BEFORE DELETE ON cp_question_bank_parts
WHEN EXISTS(SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(OLD.question_id,OLD.revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

CREATE TRIGGER cp_qbank_part_update BEFORE UPDATE ON cp_question_bank_parts
WHEN EXISTS(SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(OLD.question_id,OLD.revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

CREATE TRIGGER cp_qbank_answer_provenance_insert BEFORE INSERT ON cp_answer_provenance
WHEN EXISTS(SELECT 1 FROM cp_answer_versions q WHERE q.id=NEW.answer_id AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

CREATE TRIGGER cp_qbank_answer_provenance_delete BEFORE DELETE ON cp_answer_provenance
WHEN EXISTS(SELECT 1 FROM cp_answer_versions q WHERE q.id=OLD.answer_id AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Published question bank data is immutable'); END;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0112','Universal question bank','academic-phase-1');
