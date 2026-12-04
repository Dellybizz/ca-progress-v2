ALTER TABLE cp_direct_question_submissions ADD COLUMN deleted_at TEXT;
ALTER TABLE cp_direct_question_submissions ADD COLUMN deleted_by TEXT;

CREATE TRIGGER cp_direct_deleted_draft_publish_guard BEFORE UPDATE OF state ON question_versions
WHEN NEW.state='published' AND EXISTS (
  SELECT 1 FROM cp_direct_question_submissions s
  WHERE s.question_id=OLD.question_id AND s.revision=OLD.revision AND s.deleted_at IS NOT NULL
)
BEGIN SELECT RAISE(ABORT,'Restore the deleted upload before publishing it'); END;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0130','Recoverable deletion of direct question drafts','direct-question-admin');
