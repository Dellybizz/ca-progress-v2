-- Persist the optional verified source occurrence on the existing Practice item.
ALTER TABLE cp_practice_session_items ADD COLUMN source_occurrence_id TEXT REFERENCES cp_question_occurrences(id);

CREATE TRIGGER cp_practice_occurrence_scope BEFORE INSERT ON cp_practice_session_items
WHEN NEW.source_occurrence_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
  JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
  WHERE o.id=NEW.source_occurrence_id AND o.question_id=NEW.question_id AND o.question_revision=NEW.question_revision
    AND o.verification_state='verified' AND d.rights_state='authorized'
)
BEGIN SELECT RAISE(ABORT,'Practice occurrence requires the matching verified question revision'); END;

CREATE TRIGGER cp_practice_occurrence_pin_immutable BEFORE UPDATE OF source_occurrence_id ON cp_practice_session_items
WHEN NEW.source_occurrence_id IS NOT OLD.source_occurrence_id
BEGIN SELECT RAISE(ABORT,'Practice occurrence is immutable'); END;

CREATE TABLE cp_practice_session_requests (
  user_id TEXT NOT NULL,
  request_key TEXT NOT NULL,
  session_id TEXT NOT NULL UNIQUE,
  PRIMARY KEY(user_id,request_key),
  FOREIGN KEY(session_id,user_id) REFERENCES cp_practice_sessions(id,user_id) ON DELETE CASCADE
);

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0118','Owned Practice selection and occurrence pins','practice-phase-2-02');
