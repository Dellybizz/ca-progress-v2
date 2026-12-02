CREATE TABLE cp_intelligence_relationships (
  id TEXT PRIMARY KEY NOT NULL,
  left_id TEXT NOT NULL,
  left_revision INTEGER NOT NULL,
  right_id TEXT NOT NULL,
  right_revision INTEGER NOT NULL,
  rule_key TEXT NOT NULL,
  rule_revision INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('exact_repeat','reworded_repeat','numeric_variant','structural_variant','concept_related')),
  confidence INTEGER NOT NULL CHECK(confidence BETWEEN 0 AND 100),
  evidence_json TEXT NOT NULL CHECK(json_valid(evidence_json)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','verified','rejected')),
  reviewer_id TEXT,
  review_evidence TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  CHECK(left_id < right_id),
  CHECK((state='pending' AND reviewer_id IS NULL AND review_evidence IS NULL AND reviewed_at IS NULL)
    OR (state<>'pending' AND reviewer_id IS NOT NULL AND review_evidence IS NOT NULL AND reviewed_at IS NOT NULL)),
  UNIQUE(left_id,left_revision,right_id,right_revision,rule_key,rule_revision),
  FOREIGN KEY(left_id,left_revision) REFERENCES cp_question_bank_versions(question_id,revision),
  FOREIGN KEY(right_id,right_revision) REFERENCES cp_question_bank_versions(question_id,revision),
  FOREIGN KEY(rule_key,rule_revision) REFERENCES cp_classification_rule_versions(rule_key,revision)
);
CREATE INDEX cp_intelligence_right ON cp_intelligence_relationships(right_id,right_revision,state);
CREATE TRIGGER cp_intelligence_relationship_review_lock BEFORE UPDATE ON cp_intelligence_relationships
WHEN OLD.state<>'pending' BEGIN SELECT RAISE(ABORT,'Reviewed relationship is immutable'); END;
CREATE TRIGGER cp_intelligence_relationship_delete_lock BEFORE DELETE ON cp_intelligence_relationships
WHEN OLD.state<>'pending' BEGIN SELECT RAISE(ABORT,'Reviewed relationship is immutable'); END;

CREATE TABLE cp_intelligence_family_evidence (
  family_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  relationship_id TEXT NOT NULL REFERENCES cp_intelligence_relationships(id),
  reviewer_id TEXT NOT NULL,
  PRIMARY KEY(family_id,question_id),
  FOREIGN KEY(family_id,question_id) REFERENCES cp_question_family_members(family_id,question_id)
);
CREATE TABLE cp_intelligence_score_runs (
  id TEXT PRIMARY KEY NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  attempt_id TEXT NOT NULL REFERENCES cp_attempt_keys(id),
  rule_key TEXT NOT NULL,
  rule_revision INTEGER NOT NULL,
  score_kind TEXT NOT NULL CHECK(score_kind IN ('priority','difficulty')),
  status TEXT NOT NULL CHECK(status IN ('scored','provisional','unclassified','ineligible')),
  score INTEGER CHECK(score BETWEEN 0 AND 100),
  category TEXT,
  inputs_json TEXT NOT NULL CHECK(json_valid(inputs_json)),
  explanation_json TEXT NOT NULL CHECK(json_valid(explanation_json)),
  calculated_at TEXT NOT NULL,
  CHECK((status='scored')=(score IS NOT NULL)),
  CHECK((score IS NULL)=(category IS NULL)),
  FOREIGN KEY(question_id,question_revision) REFERENCES cp_question_bank_versions(question_id,revision),
  FOREIGN KEY(rule_key,rule_revision) REFERENCES cp_classification_rule_versions(rule_key,revision)
);
CREATE INDEX cp_intelligence_score_lookup ON cp_intelligence_score_runs(attempt_id,rule_key,rule_revision,score_kind,question_id,question_revision,calculated_at DESC);
CREATE TRIGGER cp_intelligence_score_keep_update BEFORE UPDATE ON cp_intelligence_score_runs
BEGIN SELECT RAISE(ABORT,'Score run is immutable'); END;
CREATE TRIGGER cp_intelligence_score_keep_delete BEFORE DELETE ON cp_intelligence_score_runs
BEGIN SELECT RAISE(ABORT,'Score run is immutable'); END;

CREATE TABLE cp_intelligence_coverage (
  document_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_source_documents(id),
  file_id TEXT NOT NULL REFERENCES cp_document_files(id),
  reviewer_id TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
  reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0114','Academic question intelligence and reviewed score evidence','academic-phase-1');
