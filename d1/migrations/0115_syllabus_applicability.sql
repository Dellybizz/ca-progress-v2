CREATE TABLE cp_syllabus_version_reviews (
  taxonomy_revision_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_taxonomy_revisions(id),
  reviewer_id TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
  reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER cp_syllabus_version_reviews_update_lock BEFORE UPDATE ON cp_syllabus_version_reviews
BEGIN SELECT RAISE(ABORT,'Syllabus publication review is immutable'); END;
CREATE TRIGGER cp_syllabus_version_reviews_delete_lock BEFORE DELETE ON cp_syllabus_version_reviews
BEGIN SELECT RAISE(ABORT,'Syllabus publication review is immutable'); END;

CREATE TABLE cp_attempt_syllabus_pins (
  attempt_id TEXT NOT NULL REFERENCES cp_attempt_keys(id),
  generation INTEGER NOT NULL CHECK(generation>0),
  taxonomy_revision_id TEXT NOT NULL REFERENCES cp_taxonomy_revisions(id),
  reviewer_id TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(attempt_id,generation)
);
CREATE TRIGGER cp_attempt_syllabus_review_insert BEFORE INSERT ON cp_attempt_syllabus_pins
WHEN NOT EXISTS(SELECT 1 FROM cp_attempt_keys a JOIN cp_taxonomy_revisions t ON t.scheme_node_id=a.scheme_node_id
  WHERE a.id=NEW.attempt_id AND t.id=NEW.taxonomy_revision_id AND t.state='published')
 OR NEW.generation<>coalesce((SELECT max(generation) FROM cp_attempt_syllabus_pins WHERE attempt_id=NEW.attempt_id),0)+1
BEGIN SELECT RAISE(ABORT,'Syllabus pin must be published and advance by one'); END;

CREATE TABLE cp_statutory_amendments (
  id TEXT PRIMARY KEY NOT NULL,
  scheme_node_id TEXT NOT NULL REFERENCES cp_taxonomy_nodes(id),
  paper_node_id TEXT NOT NULL REFERENCES cp_taxonomy_nodes(id),
  scope_json TEXT NOT NULL CHECK(json_valid(scope_json) AND json_type(scope_json)='array'),
  provision TEXT NOT NULL CHECK(length(trim(provision))>0),
  title TEXT NOT NULL CHECK(length(trim(title))>0),
  official_url TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','rejected')),
  author_id TEXT NOT NULL,
  reviewer_id TEXT,
  reviewer_notes TEXT,
  reviewed_at TEXT,
  CHECK((state='draft')=(reviewer_id IS NULL)),
  CHECK((reviewer_id IS NULL)=(reviewer_notes IS NULL)),
  CHECK((reviewer_id IS NULL)=(reviewed_at IS NULL))
);
CREATE TABLE cp_amendment_attempts (
  amendment_id TEXT NOT NULL REFERENCES cp_statutory_amendments(id),
  attempt_id TEXT NOT NULL REFERENCES cp_attempt_keys(id),
  PRIMARY KEY(amendment_id,attempt_id)
);
CREATE INDEX cp_amendment_attempt_lookup ON cp_amendment_attempts(attempt_id,amendment_id);
CREATE TRIGGER cp_amendment_attempt_guard BEFORE INSERT ON cp_amendment_attempts
WHEN NOT EXISTS(SELECT 1 FROM cp_statutory_amendments m JOIN cp_attempt_keys a ON a.scheme_node_id=m.scheme_node_id
  WHERE m.id=NEW.amendment_id AND a.id=NEW.attempt_id AND m.state='draft')
BEGIN SELECT RAISE(ABORT,'Amendment attempt must match a draft amendment scheme'); END;
CREATE TRIGGER cp_amendment_keep BEFORE UPDATE ON cp_statutory_amendments
WHEN OLD.state<>'draft' BEGIN SELECT RAISE(ABORT,'Reviewed amendment is immutable'); END;
CREATE TRIGGER cp_amendment_keep_delete BEFORE DELETE ON cp_statutory_amendments
WHEN OLD.state<>'draft' BEGIN SELECT RAISE(ABORT,'Reviewed amendment is immutable'); END;

CREATE TABLE cp_amendment_candidates (
  amendment_id TEXT NOT NULL REFERENCES cp_statutory_amendments(id),
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','affected','cleared')),
  reason_json TEXT NOT NULL CHECK(json_valid(reason_json)),
  reviewer_id TEXT,
  review_notes TEXT,
  reviewed_at TEXT,
  PRIMARY KEY(amendment_id,question_id,question_revision),
  FOREIGN KEY(question_id,question_revision) REFERENCES cp_question_bank_versions(question_id,revision),
  CHECK((state='pending')=(reviewer_id IS NULL)),
  CHECK((reviewer_id IS NULL)=(review_notes IS NULL)),
  CHECK((reviewer_id IS NULL)=(reviewed_at IS NULL))
);
CREATE TABLE cp_amendment_candidate_answers (
  amendment_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  answer_id TEXT NOT NULL,
  PRIMARY KEY(amendment_id,question_id,question_revision,answer_id),
  FOREIGN KEY(amendment_id,question_id,question_revision) REFERENCES cp_amendment_candidates(amendment_id,question_id,question_revision),
  FOREIGN KEY(answer_id,question_id,question_revision) REFERENCES cp_answer_versions(id,question_id,question_revision)
);

CREATE TABLE cp_applicability_decisions (
  id TEXT PRIMARY KEY NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  attempt_id TEXT NOT NULL,
  syllabus_generation INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('applicable','amendment_required','historical_only','pending','outside_syllabus')),
  answer_id TEXT,
  reviewer_id TEXT NOT NULL,
  evidence_url TEXT NOT NULL,
  review_notes TEXT NOT NULL CHECK(length(trim(review_notes))>0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(question_id,question_revision) REFERENCES cp_question_bank_versions(question_id,revision),
  FOREIGN KEY(answer_id,question_id,question_revision) REFERENCES cp_answer_versions(id,question_id,question_revision),
  FOREIGN KEY(attempt_id,syllabus_generation) REFERENCES cp_attempt_syllabus_pins(attempt_id,generation)
);
CREATE INDEX cp_applicability_current ON cp_applicability_decisions(attempt_id,syllabus_generation,question_id,question_revision,created_at DESC);

CREATE TABLE cp_amendment_replacements (
  amendment_id TEXT NOT NULL,
  original_question_id TEXT NOT NULL,
  original_question_revision INTEGER NOT NULL,
  original_answer_id TEXT NOT NULL,
  updated_question_revision INTEGER NOT NULL CHECK(updated_question_revision>original_question_revision),
  updated_answer_id TEXT NOT NULL,
  reviewer_id TEXT NOT NULL,
  review_notes TEXT NOT NULL CHECK(length(trim(review_notes))>0),
  PRIMARY KEY(amendment_id,original_question_id,original_question_revision,updated_question_revision),
  FOREIGN KEY(amendment_id,original_question_id,original_question_revision)
    REFERENCES cp_amendment_candidates(amendment_id,question_id,question_revision),
  FOREIGN KEY(original_answer_id,original_question_id,original_question_revision)
    REFERENCES cp_answer_versions(id,question_id,question_revision),
  FOREIGN KEY(updated_answer_id,original_question_id,updated_question_revision)
    REFERENCES cp_answer_versions(id,question_id,question_revision)
);

CREATE TABLE cp_historical_answer_pins (
  occurrence_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_question_occurrences(id),
  answer_id TEXT NOT NULL REFERENCES cp_answer_versions(id),
  original_status TEXT NOT NULL CHECK(original_status IN ('applicable','amendment_required','historical_only','pending','outside_syllabus')),
  reviewer_id TEXT NOT NULL,
  review_notes TEXT NOT NULL CHECK(length(trim(review_notes))>0)
);
CREATE TRIGGER cp_historical_answer_pin_guard BEFORE INSERT ON cp_historical_answer_pins
WHEN NOT EXISTS(SELECT 1 FROM cp_question_occurrences o JOIN cp_answer_versions a
  ON (a.question_id,a.question_revision)=(o.question_id,o.question_revision)
  JOIN cp_answer_provenance p ON p.answer_id=a.id
  WHERE o.id=NEW.occurrence_id AND o.verification_state='verified' AND a.id=NEW.answer_id
  AND a.state='published' AND p.reviewer_id IS NOT NULL AND p.origin IN ('official','ca-progress'))
BEGIN SELECT RAISE(ABORT,'Historical answer must be verified and match the original revision'); END;

CREATE TRIGGER cp_attempt_syllabus_pins_update_lock BEFORE UPDATE ON cp_attempt_syllabus_pins
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_attempt_syllabus_pins_delete_lock BEFORE DELETE ON cp_attempt_syllabus_pins
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_applicability_decisions_update_lock BEFORE UPDATE ON cp_applicability_decisions
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_applicability_decisions_delete_lock BEFORE DELETE ON cp_applicability_decisions
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_amendment_replacements_update_lock BEFORE UPDATE ON cp_amendment_replacements
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_amendment_replacements_delete_lock BEFORE DELETE ON cp_amendment_replacements
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_historical_answer_pins_update_lock BEFORE UPDATE ON cp_historical_answer_pins
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_historical_answer_pins_delete_lock BEFORE DELETE ON cp_historical_answer_pins
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_amendment_candidate_answers_update_lock BEFORE UPDATE ON cp_amendment_candidate_answers
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_amendment_candidate_answers_delete_lock BEFORE DELETE ON cp_amendment_candidate_answers
BEGIN SELECT RAISE(ABORT,'Applicability history is immutable'); END;

CREATE TRIGGER cp_amendment_attempts_update_guard BEFORE UPDATE ON cp_amendment_attempts
WHEN EXISTS(SELECT 1 FROM cp_statutory_amendments WHERE id=OLD.amendment_id AND state<>'draft')
BEGIN SELECT RAISE(ABORT,'Reviewed amendment attempt scope is immutable'); END;

CREATE TRIGGER cp_amendment_attempts_delete_guard BEFORE DELETE ON cp_amendment_attempts
WHEN EXISTS(SELECT 1 FROM cp_statutory_amendments WHERE id=OLD.amendment_id AND state<>'draft')
BEGIN SELECT RAISE(ABORT,'Reviewed amendment attempt scope is immutable'); END;

CREATE TRIGGER cp_amendment_candidates_review_delete_lock BEFORE DELETE ON cp_amendment_candidates
WHEN OLD.state<>'pending' BEGIN SELECT RAISE(ABORT,'Candidate review is immutable'); END;
CREATE TRIGGER cp_amendment_candidates_review_lock BEFORE UPDATE ON cp_amendment_candidates
WHEN OLD.state<>'pending' BEGIN SELECT RAISE(ABORT,'Candidate review is immutable'); END;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0115','Attempt-specific syllabus and statutory applicability','academic-phase-1');
