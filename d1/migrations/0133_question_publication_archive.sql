CREATE TABLE cp_question_publication_archive (
 question_id TEXT NOT NULL, revision INTEGER NOT NULL, archived_by TEXT NOT NULL, reason TEXT NOT NULL,
 archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(question_id,revision),
 FOREIGN KEY(question_id,revision) REFERENCES question_versions(question_id,revision)
);
DROP VIEW cp_public_question_headers;
CREATE VIEW cp_public_question_headers AS
SELECT v.question_id,v.revision,v.level,v.subject,v.chapter,v.scheme,v.title,v.marks_half
FROM question_versions v
WHERE v.state='published' AND NOT EXISTS(SELECT 1 FROM cp_question_publication_archive a WHERE a.question_id=v.question_id AND a.revision=v.revision) AND (
  NOT EXISTS(SELECT 1 FROM cp_publication_items i
    WHERE i.master_id=v.question_id AND i.revision=v.revision)
  OR EXISTS(SELECT 1 FROM cp_publication_items i
    JOIN cp_academic_publication_outbox j ON j.file_id=i.file_id
    JOIN cp_document_repository_state s ON s.document_id=j.document_id
    JOIN cp_source_documents d ON d.id=s.document_id
    WHERE i.master_id=v.question_id AND i.revision=v.revision
      AND i.occurrence_id IS NOT NULL AND s.stage='published' AND d.rights_state='authorized'
      AND s.approved_file_id=i.file_id AND s.current_original_id=i.file_id)
);
DROP VIEW cp_verified_question_source_occurrences;
CREATE VIEW cp_verified_question_source_occurrences AS
SELECT src.* FROM (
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
      AND NOT EXISTS(SELECT 1 FROM cp_question_publication_archive a WHERE a.question_id=o.question_id AND a.revision=o.question_revision)
      AND d.paper_node_id=x.paper_node_id AND d.source_type=x.source_type
      AND d.attempt_id IS x.attempt_id AND d.series_number IS x.series_number
      AND lower(trim(o.original_number))=lower(trim(x.original_number))
      AND (x.source_type<>'SM' OR d.official_url=x.reference_url)
      AND NOT EXISTS(SELECT 1 FROM cp_document_repository_state s WHERE s.document_id=d.id
        AND (s.stage IN ('archived','superseded','rejected') OR
             (s.current_original_id IS NOT NULL AND s.current_original_id<>o.original_file_id)))
  )
) src WHERE NOT EXISTS(SELECT 1 FROM cp_question_publication_archive a WHERE a.question_id=src.question_id AND a.revision=src.question_revision);
CREATE TABLE cp_question_replacement_guards (
 id TEXT PRIMARY KEY, expected_count INTEGER NOT NULL, actual_count INTEGER NOT NULL,
 CHECK(expected_count=actual_count)
);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0133','Recoverable published question removal','schema-v3-question-bank');
