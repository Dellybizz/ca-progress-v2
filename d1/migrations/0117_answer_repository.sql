CREATE TABLE cp_answer_artifacts (
  answer_id TEXT PRIMARY KEY REFERENCES cp_answer_versions(id),
  file_id TEXT NOT NULL REFERENCES cp_document_files(id),
  occurrence_id TEXT NOT NULL REFERENCES cp_question_occurrences(id),
  page INTEGER NOT NULL CHECK(page > 0),
  coverage TEXT NOT NULL CHECK(coverage IN ('partial','complete')),
  labels_json TEXT NOT NULL CHECK(json_valid(labels_json)),
  match_evidence TEXT,
  UNIQUE(file_id,occurrence_id)
);

CREATE TRIGGER cp_answer_artifact_keep BEFORE UPDATE ON cp_answer_artifacts
BEGIN SELECT RAISE(ABORT,'Answer file pins are immutable'); END;
CREATE TRIGGER cp_answer_artifact_no_delete BEFORE DELETE ON cp_answer_artifacts
BEGIN SELECT RAISE(ABORT,'Answer file pins are immutable'); END;

CREATE TABLE cp_missing_answer_tasks (
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  priority INTEGER NOT NULL DEFAULT 0 CHECK(priority BETWEEN 0 AND 100),
  work_state TEXT NOT NULL DEFAULT 'open' CHECK(work_state IN ('open','generation-pending','correction-required')),
  PRIMARY KEY(question_id,question_revision),
  FOREIGN KEY(question_id,question_revision) REFERENCES cp_question_bank_versions(question_id,revision)
);
INSERT INTO cp_missing_answer_tasks(question_id,question_revision)
SELECT question_id,revision FROM cp_public_question_headers;

CREATE TRIGGER cp_missing_answer_on_publish AFTER UPDATE OF state ON question_versions
WHEN NEW.state='published' AND EXISTS(SELECT 1 FROM cp_question_bank_versions b
  WHERE b.question_id=NEW.question_id AND b.revision=NEW.revision)
BEGIN
  INSERT INTO cp_missing_answer_tasks(question_id,question_revision)
  VALUES(NEW.question_id,NEW.revision) ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER cp_r3_test_freeze_answer_eligibility BEFORE UPDATE OF state ON cp_test_papers
WHEN NEW.state='frozen' AND OLD.state='draft' AND EXISTS(
  SELECT 1 FROM cp_test_paper_items i
  JOIN cp_question_bank_versions q ON (q.question_id,q.revision)=(i.question_id,i.question_revision)
  JOIN cp_answer_versions answer ON answer.id=i.answer_id
  LEFT JOIN cp_answer_provenance p ON p.answer_id=i.answer_id
  LEFT JOIN cp_answer_artifacts a ON a.answer_id=i.answer_id
  WHERE i.test_id=OLD.test_id AND (
    p.reviewer_id IS NULL OR p.origin NOT IN ('official','ca-progress') OR a.coverage='partial'
    OR (coalesce(a.file_id,answer.official_file_id) IS NOT NULL AND NOT EXISTS(
      SELECT 1 FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
      WHERE f.id=coalesce(a.file_id,answer.official_file_id) AND d.rights_state='authorized'))
    OR EXISTS(SELECT 1 FROM cp_question_bank_parts b
      WHERE (b.question_id,b.revision)=(i.question_id,i.question_revision)
        AND NOT EXISTS(SELECT 1 FROM cp_question_parts child WHERE (child.question_id,child.revision)=(b.question_id,b.revision) AND child.parent_key=b.part_key)
        AND CASE WHEN b.format IN ('mcq','case-mcq','true-false')
          THEN NOT EXISTS(SELECT 1 FROM cp_answer_keys k WHERE k.answer_id=i.answer_id AND k.part_key=b.part_key)
          ELSE NOT EXISTS(SELECT 1 FROM cp_marking_rubrics r WHERE r.answer_id=i.answer_id AND r.part_key=b.part_key)
        END)
  )
) BEGIN SELECT RAISE(ABORT,'Structured test needs verified complete keys or rubrics'); END;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0117','Prepared answer artifacts and missing answer tasks','academic-r3');
