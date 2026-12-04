CREATE TABLE cp_direct_verified_occurrences (
  id TEXT PRIMARY KEY NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  paper_node_id TEXT NOT NULL REFERENCES cp_taxonomy_nodes(id),
  source_type TEXT NOT NULL CHECK(source_type IN ('PYQ','RTP','MTP','SM')),
  attempt_id TEXT REFERENCES cp_attempt_keys(id),
  series_number INTEGER,
  original_number TEXT NOT NULL,
  reference_url TEXT NOT NULL,
  reviewer_id TEXT NOT NULL,
  review_evidence TEXT NOT NULL CHECK(length(trim(review_evidence)) > 0),
  rights_reference TEXT NOT NULL CHECK(length(trim(rights_reference)) > 0),
  reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(question_id, question_revision)
    REFERENCES cp_direct_question_submissions(question_id, revision)
);
CREATE UNIQUE INDEX cp_direct_occurrence_identity ON cp_direct_verified_occurrences (
  paper_node_id, source_type, coalesce(attempt_id,''), coalesce(series_number,0),
  lower(trim(original_number)), CASE WHEN source_type='SM' THEN reference_url ELSE '' END
);
CREATE VIEW cp_verified_question_source_occurrences AS
SELECT o.id, o.question_id, o.question_revision, o.original_file_id,
  d.id AS document_id, d.paper_node_id, d.source_type, d.attempt_id, d.series_number,
  o.original_number, d.official_url AS reference_url
FROM cp_question_occurrences o
JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
JOIN cp_document_files f ON f.id=o.original_file_id
JOIN cp_source_documents d ON d.id=f.document_id
WHERE o.verification_state='verified' AND d.rights_state='authorized'
  AND NOT EXISTS(SELECT 1 FROM cp_document_repository_state s WHERE s.document_id=d.id
    AND (s.stage IN ('archived','superseded','rejected') OR
         (s.current_original_id IS NOT NULL AND s.current_original_id<>o.original_file_id)))
UNION ALL
SELECT x.id,x.question_id,x.question_revision,NULL,NULL,x.paper_node_id,x.source_type,x.attempt_id,
  x.series_number,x.original_number,x.reference_url
FROM cp_direct_verified_occurrences x
JOIN question_versions q ON q.question_id=x.question_id AND q.revision=x.question_revision
WHERE q.state='published'
  AND NOT EXISTS(
    SELECT 1 FROM cp_question_occurrences o
    JOIN cp_document_files f ON f.id=o.original_file_id
    JOIN cp_source_documents d ON d.id=f.document_id
    WHERE o.verification_state='verified' AND d.rights_state='authorized'
      AND d.paper_node_id=x.paper_node_id AND d.source_type=x.source_type
      AND d.attempt_id IS x.attempt_id AND d.series_number IS x.series_number
      AND lower(trim(o.original_number))=lower(trim(x.original_number))
      AND (x.source_type<>'SM' OR d.official_url=x.reference_url)
      AND NOT EXISTS(SELECT 1 FROM cp_document_repository_state s WHERE s.document_id=d.id
        AND (s.stage IN ('archived','superseded','rejected') OR
             (s.current_original_id IS NOT NULL AND s.current_original_id<>o.original_file_id)))
  );

-- Both ingestion paths are checked inside the database write transaction.
CREATE TRIGGER cp_direct_occurrence_conflicts_with_pdf BEFORE INSERT ON cp_direct_verified_occurrences
WHEN EXISTS (
  SELECT 1 FROM cp_verified_question_source_occurrences o
  WHERE o.original_file_id IS NOT NULL AND o.paper_node_id=NEW.paper_node_id AND o.source_type=NEW.source_type
    AND o.attempt_id IS NEW.attempt_id AND o.series_number IS NEW.series_number
    AND lower(trim(o.original_number))=lower(trim(NEW.original_number))
    AND (NEW.source_type<>'SM' OR o.reference_url=NEW.reference_url)
)
BEGIN SELECT RAISE(ABORT,'Occurrence already verified through PDF ingestion'); END;

CREATE TRIGGER cp_pdf_occurrence_conflicts_with_direct BEFORE INSERT ON cp_question_occurrences
WHEN NEW.verification_state='verified' AND EXISTS (
  SELECT 1 FROM cp_document_files f
  JOIN cp_source_documents d ON d.id=f.document_id
  JOIN cp_direct_verified_occurrences o ON o.paper_node_id=d.paper_node_id AND o.source_type=d.source_type
    AND o.attempt_id IS d.attempt_id AND o.series_number IS d.series_number
    AND lower(trim(o.original_number))=lower(trim(NEW.original_number))
    AND (o.source_type<>'SM' OR o.reference_url=d.official_url)
  WHERE f.id=NEW.original_file_id
)
BEGIN SELECT RAISE(ABORT,'Occurrence already verified through direct submission'); END;

CREATE TRIGGER cp_pdf_occurrence_update_conflicts_with_direct BEFORE UPDATE OF verification_state,original_file_id,original_number ON cp_question_occurrences
WHEN NEW.verification_state='verified' AND EXISTS (
  SELECT 1 FROM cp_document_files f
  JOIN cp_source_documents d ON d.id=f.document_id
  JOIN cp_direct_verified_occurrences o ON o.paper_node_id=d.paper_node_id AND o.source_type=d.source_type
    AND o.attempt_id IS d.attempt_id AND o.series_number IS d.series_number
    AND lower(trim(o.original_number))=lower(trim(NEW.original_number))
    AND (o.source_type<>'SM' OR o.reference_url=d.official_url)
  WHERE f.id=NEW.original_file_id
)
BEGIN SELECT RAISE(ABORT,'Occurrence already verified through direct submission'); END;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0128','direct_verified_occurrences','direct-question-phase1');
