-- Phase 1.03. Additive D1 foundation. Existing readers and writers remain unchanged.
CREATE TABLE cp_taxonomy_nodes (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('course','scheme','group','paper','section','module','chapter','unit','topic','subtopic','concept')),
  kind_rank INTEGER GENERATED ALWAYS AS (instr('|course|scheme|group|paper|section|module|chapter|unit|topic|subtopic|concept|','|'||kind||'|')) STORED,
  UNIQUE(id,kind_rank)
);

CREATE TABLE cp_taxonomy_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  scheme_node_id TEXT NOT NULL REFERENCES cp_taxonomy_nodes(id),
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published')),
  source_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id,scheme_node_id)
);

CREATE TABLE cp_taxonomy_memberships (
  revision_id TEXT NOT NULL REFERENCES cp_taxonomy_revisions(id),
  node_id TEXT NOT NULL,
  kind_rank INTEGER NOT NULL,
  parent_id TEXT,
  parent_rank INTEGER,
  label TEXT NOT NULL CHECK(length(trim(label)) > 0),
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal > 0),
  official_designation TEXT,
  official_subdivision TEXT,
  source_url TEXT,
  official_paper_number INTEGER CHECK(official_paper_number IS NULL OR typeof(official_paper_number)='integer' AND official_paper_number>0),
  PRIMARY KEY(revision_id,node_id),
  UNIQUE(revision_id,node_id,kind_rank),
  FOREIGN KEY(node_id,kind_rank) REFERENCES cp_taxonomy_nodes(id,kind_rank),
  FOREIGN KEY(revision_id,parent_id,parent_rank) REFERENCES cp_taxonomy_memberships(revision_id,node_id,kind_rank) DEFERRABLE INITIALLY DEFERRED,
  CHECK((parent_id IS NULL AND parent_rank IS NULL AND kind_rank=1) OR
        (parent_id IS NOT NULL AND parent_rank IS NOT NULL AND parent_rank < kind_rank))
);
CREATE UNIQUE INDEX cp_taxonomy_sibling_order ON cp_taxonomy_memberships(revision_id,coalesce(parent_id,''),kind_rank,ordinal);

CREATE TABLE cp_taxonomy_aliases (
  revision_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  alias TEXT NOT NULL COLLATE NOCASE CHECK(length(trim(alias))>0),
  PRIMARY KEY(revision_id,node_id,alias),
  FOREIGN KEY(revision_id,node_id) REFERENCES cp_taxonomy_memberships(revision_id,node_id)
);
CREATE INDEX cp_taxonomy_alias_lookup ON cp_taxonomy_aliases(revision_id,alias);

-- Link to existing taxonomy only after an explicit reconciliation.
CREATE TABLE cp_taxonomy_legacy_links (
  node_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_taxonomy_nodes(id),
  level_id TEXT UNIQUE REFERENCES course_levels(id),
  group_id TEXT UNIQUE REFERENCES course_groups(id),
  subject_id TEXT UNIQUE REFERENCES subjects(id),
  catalog_node_id TEXT UNIQUE REFERENCES academic_catalog_nodes(canonical_id),
  CHECK((level_id IS NOT NULL)+(group_id IS NOT NULL)+(subject_id IS NOT NULL)+(catalog_node_id IS NOT NULL)=1)
);

CREATE TABLE cp_attempt_keys (
  id TEXT PRIMARY KEY NOT NULL,
  scheme_node_id TEXT NOT NULL REFERENCES cp_taxonomy_nodes(id),
  attempt_key TEXT NOT NULL CHECK(attempt_key GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]' AND substr(attempt_key,6,2) BETWEEN '01' AND '12'),
  label TEXT NOT NULL,
  evidence_status TEXT NOT NULL CHECK(evidence_status IN ('past-paper-in-archive','study-material-reference')),
  source_url TEXT NOT NULL,
  material_revision_id TEXT REFERENCES cp_taxonomy_revisions(id),
  legacy_attempt_id TEXT UNIQUE REFERENCES exam_attempts(id),
  FOREIGN KEY(material_revision_id,scheme_node_id) REFERENCES cp_taxonomy_revisions(id,scheme_node_id),
  UNIQUE(scheme_node_id,attempt_key),
  UNIQUE(id,scheme_node_id)
);

CREATE TABLE cp_source_types (
  code TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL,
  requires_attempt INTEGER NOT NULL CHECK(requires_attempt IN (0,1)),
  supports_series INTEGER NOT NULL CHECK(supports_series IN (0,1)),
  UNIQUE(code,requires_attempt,supports_series)
);
CREATE TABLE cp_source_documents (
  id TEXT PRIMARY KEY NOT NULL,
  identity_key TEXT NOT NULL UNIQUE CHECK(length(trim(identity_key))>0),
  taxonomy_revision_id TEXT NOT NULL REFERENCES cp_taxonomy_revisions(id),
  paper_node_id TEXT NOT NULL,
  scheme_node_id TEXT NOT NULL REFERENCES cp_taxonomy_nodes(id),
  attempt_id TEXT,
  source_type TEXT NOT NULL,
  requires_attempt INTEGER NOT NULL,
  supports_series INTEGER NOT NULL,
  original_designation TEXT NOT NULL CHECK(length(trim(original_designation))>0),
  original_paper_label TEXT NOT NULL CHECK(length(trim(original_paper_label))>0),
  official_url TEXT,
  publication_date TEXT,
  series_status TEXT NOT NULL CHECK(series_status IN ('verified','not-stated','pending')),
  series_number INTEGER CHECK(series_number IS NULL OR typeof(series_number)='integer' AND series_number>0),
  rights_state TEXT NOT NULL DEFAULT 'pending' CHECK(rights_state IN ('pending','link-only','authorized')),
  curated_resource_id TEXT REFERENCES curated_resources(id),
  FOREIGN KEY(taxonomy_revision_id,scheme_node_id) REFERENCES cp_taxonomy_revisions(id,scheme_node_id),
  FOREIGN KEY(source_type,requires_attempt,supports_series) REFERENCES cp_source_types(code,requires_attempt,supports_series),
  FOREIGN KEY(taxonomy_revision_id,paper_node_id) REFERENCES cp_taxonomy_memberships(revision_id,node_id),
  FOREIGN KEY(attempt_id,scheme_node_id) REFERENCES cp_attempt_keys(id,scheme_node_id),
  CHECK(requires_attempt=0 OR attempt_id IS NOT NULL),
  CHECK((series_status='verified' AND series_number IS NOT NULL AND supports_series=1) OR (series_status<>'verified' AND series_number IS NULL))
);
CREATE INDEX cp_documents_catalogue ON cp_source_documents(paper_node_id,attempt_id,source_type,series_number);
CREATE INDEX cp_documents_curated ON cp_source_documents(curated_resource_id);

CREATE TABLE cp_document_files (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL REFERENCES cp_source_documents(id),
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>0),
  role TEXT NOT NULL CHECK(role IN ('original','edition','extraction')),
  sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  object_key TEXT NOT NULL,
  byte_count INTEGER NOT NULL CHECK(typeof(byte_count)='integer' AND byte_count>0),
  page_count INTEGER CHECK(page_count IS NULL OR typeof(page_count)='integer' AND page_count>0),
  derived_from_file_id TEXT REFERENCES cp_document_files(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(document_id,role,revision),
  UNIQUE(document_id,role,sha256),
  CHECK((role='original' AND derived_from_file_id IS NULL) OR (role<>'original' AND derived_from_file_id IS NOT NULL)),
  CHECK(derived_from_file_id IS NULL OR derived_from_file_id<>id)
);
CREATE INDEX cp_files_checksum ON cp_document_files(sha256);
CREATE TRIGGER cp_file_no_update BEFORE UPDATE ON cp_document_files BEGIN SELECT RAISE(ABORT,'Immutable file version'); END;
CREATE TRIGGER cp_file_no_delete BEFORE DELETE ON cp_document_files BEGIN SELECT RAISE(ABORT,'Immutable file version'); END;

CREATE TABLE cp_document_sections (
  file_id TEXT NOT NULL REFERENCES cp_document_files(id),
  section_key TEXT NOT NULL,
  parent_key TEXT,
  label TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal>0),
  first_page INTEGER NOT NULL CHECK(typeof(first_page)='integer' AND first_page>0),
  last_page INTEGER NOT NULL CHECK(typeof(last_page)='integer' AND last_page>=first_page),
  PRIMARY KEY(file_id,section_key),
  FOREIGN KEY(file_id,parent_key) REFERENCES cp_document_sections(file_id,section_key),
  CHECK(parent_key IS NULL OR parent_key<>section_key)
);
CREATE UNIQUE INDEX cp_document_section_order ON cp_document_sections(file_id,coalesce(parent_key,''),ordinal);

CREATE TABLE cp_document_relationships (
  source_id TEXT NOT NULL REFERENCES cp_source_documents(id),
  target_id TEXT NOT NULL REFERENCES cp_source_documents(id),
  relationship TEXT NOT NULL CHECK(relationship IN ('suggested_answer_to','correction_to','supersedes','supplements')),
  PRIMARY KEY(source_id,target_id,relationship),
  CHECK(source_id<>target_id)
);
CREATE INDEX cp_document_relationship_reverse ON cp_document_relationships(target_id,relationship);

CREATE TABLE cp_ingestion_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  file_id TEXT NOT NULL REFERENCES cp_document_files(id),
  pipeline_version TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','running','needs_review','complete','failed')),
  checkpoint TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(checkpoint)),
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK(typeof(retry_count)='integer' AND retry_count>=0),
  lease_until_ms INTEGER,
  last_error_code TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(file_id,pipeline_version)
);
CREATE INDEX cp_ingestion_poll ON cp_ingestion_jobs(state,lease_until_ms,updated_at);

CREATE TABLE cp_question_masters (
  id TEXT PRIMARY KEY NOT NULL,
  public_code TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO cp_question_masters(id,created_at)
  SELECT question_id,min(created_at) FROM question_versions GROUP BY question_id;
-- Preserve compatibility with the current question editor.
CREATE TRIGGER cp_master_register AFTER INSERT ON question_versions BEGIN
  INSERT OR IGNORE INTO cp_question_masters(id,created_at) VALUES(NEW.question_id,NEW.created_at);
END;
CREATE TRIGGER cp_master_keep BEFORE DELETE ON cp_question_masters
WHEN EXISTS(SELECT 1 FROM question_versions WHERE question_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'Master referenced by revisions'); END;
CREATE TRIGGER cp_master_id_keep BEFORE UPDATE OF id ON cp_question_masters
BEGIN SELECT RAISE(ABORT,'Master identity is immutable'); END;

CREATE TABLE cp_question_occurrences (
  id TEXT PRIMARY KEY NOT NULL,
  question_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  question_revision INTEGER NOT NULL,
  original_file_id TEXT NOT NULL REFERENCES cp_document_files(id),
  section_key TEXT,
  occurrence_key TEXT NOT NULL,
  original_number TEXT NOT NULL CHECK(length(trim(original_number))>0),
  printed_page_label TEXT,
  pdf_page INTEGER NOT NULL CHECK(typeof(pdf_page)='integer' AND pdf_page>0),
  marks_half INTEGER CHECK(marks_half IS NULL OR typeof(marks_half)='integer' AND marks_half>=0),
  locator_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(locator_json)),
  verification_state TEXT NOT NULL DEFAULT 'pending' CHECK(verification_state IN ('pending','verified','rejected')),
  UNIQUE(original_file_id,occurrence_key),
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision),
  FOREIGN KEY(original_file_id,section_key) REFERENCES cp_document_sections(file_id,section_key)
);
CREATE INDEX cp_occurrence_by_master ON cp_question_occurrences(question_id,question_revision);
CREATE TRIGGER cp_occurrence_original_insert BEFORE INSERT ON cp_question_occurrences
WHEN NOT EXISTS(SELECT 1 FROM cp_document_files f WHERE f.id=NEW.original_file_id AND f.role='original' AND (f.page_count IS NULL OR NEW.pdf_page<=f.page_count))
BEGIN SELECT RAISE(ABORT,'Occurrence must reference an original page'); END;
CREATE TRIGGER cp_occurrence_original_update BEFORE UPDATE OF original_file_id,pdf_page ON cp_question_occurrences
WHEN NOT EXISTS(SELECT 1 FROM cp_document_files f WHERE f.id=NEW.original_file_id AND f.role='original' AND (f.page_count IS NULL OR NEW.pdf_page<=f.page_count))
BEGIN SELECT RAISE(ABORT,'Occurrence must reference an original page'); END;
CREATE TRIGGER cp_occurrence_keep_verified BEFORE UPDATE ON cp_question_occurrences
WHEN OLD.verification_state='verified' BEGIN SELECT RAISE(ABORT,'Verified occurrence is immutable'); END;
CREATE TRIGGER cp_occurrence_keep_verified_delete BEFORE DELETE ON cp_question_occurrences
WHEN OLD.verification_state='verified' BEGIN SELECT RAISE(ABORT,'Verified occurrence is immutable'); END;

CREATE TABLE cp_case_versions (
  scenario_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>0),
  state TEXT NOT NULL CHECK(state IN ('draft','published')),
  prompt_blocks TEXT NOT NULL CHECK(json_valid(prompt_blocks) AND json_type(prompt_blocks)='array'),
  PRIMARY KEY(scenario_id,revision)
);
CREATE TRIGGER cp_case_keep BEFORE UPDATE ON cp_case_versions
WHEN OLD.state='published' BEGIN SELECT RAISE(ABORT,'Published case revision is immutable'); END;
CREATE TRIGGER cp_case_keep_delete BEFORE DELETE ON cp_case_versions
WHEN OLD.state='published' BEGIN SELECT RAISE(ABORT,'Published case revision is immutable'); END;

-- The current question_versions table remains the only question version identity.
CREATE TABLE cp_question_parts (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  part_key TEXT NOT NULL,
  depth INTEGER NOT NULL CHECK(typeof(depth)='integer' AND depth BETWEEN 0 AND 32),
  parent_key TEXT,
  parent_depth INTEGER,
  label TEXT NOT NULL CHECK(length(trim(label))>0),
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal>0),
  choice_group TEXT,
  marks_half INTEGER CHECK(marks_half IS NULL OR typeof(marks_half)='integer' AND marks_half>=0),
  prompt_blocks TEXT NOT NULL CHECK(json_valid(prompt_blocks) AND json_type(prompt_blocks)='array'),
  scenario_id TEXT,
  scenario_revision INTEGER,
  PRIMARY KEY(question_id,revision,part_key),
  UNIQUE(question_id,revision,part_key,depth),
  FOREIGN KEY(question_id,revision) REFERENCES question_versions(question_id,revision),
  FOREIGN KEY(question_id,revision,parent_key,parent_depth) REFERENCES cp_question_parts(question_id,revision,part_key,depth),
  FOREIGN KEY(scenario_id,scenario_revision) REFERENCES cp_case_versions(scenario_id,revision),
  CHECK((parent_key IS NULL AND parent_depth IS NULL AND depth=0) OR
        (parent_key IS NOT NULL AND parent_depth IS NOT NULL AND depth=parent_depth+1)),
  CHECK((scenario_id IS NULL)=(scenario_revision IS NULL))
);
CREATE UNIQUE INDEX cp_question_part_order ON cp_question_parts(question_id,revision,coalesce(parent_key,''),ordinal);
CREATE INDEX cp_question_parts_scenario ON cp_question_parts(scenario_id,scenario_revision);

CREATE TABLE cp_mcq_options (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  part_key TEXT NOT NULL,
  option_key TEXT NOT NULL,
  original_label TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal>0),
  prompt_blocks TEXT NOT NULL CHECK(json_valid(prompt_blocks) AND json_type(prompt_blocks)='array'),
  PRIMARY KEY(question_id,revision,part_key,option_key),
  UNIQUE(question_id,revision,part_key,ordinal),
  UNIQUE(question_id,revision,part_key,original_label),
  FOREIGN KEY(question_id,revision,part_key) REFERENCES cp_question_parts(question_id,revision,part_key)
);

CREATE TABLE cp_answer_versions (
  id TEXT PRIMARY KEY NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>0),
  state TEXT NOT NULL CHECK(state IN ('draft','published')),
  official_file_id TEXT REFERENCES cp_document_files(id),
  solution_blocks TEXT NOT NULL CHECK(json_valid(solution_blocks) AND json_type(solution_blocks)='array'),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(question_id,question_revision,revision),
  UNIQUE(id,question_id,question_revision),
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision)
);
CREATE TABLE cp_answer_keys (
  answer_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  part_key TEXT NOT NULL,
  option_key TEXT NOT NULL,
  PRIMARY KEY(answer_id,part_key,option_key),
  FOREIGN KEY(answer_id,question_id,question_revision) REFERENCES cp_answer_versions(id,question_id,question_revision),
  FOREIGN KEY(question_id,question_revision,part_key,option_key) REFERENCES cp_mcq_options(question_id,revision,part_key,option_key)
);
CREATE TABLE cp_marking_rubrics (
  answer_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  part_key TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal>0),
  criterion TEXT NOT NULL,
  marks_half INTEGER NOT NULL CHECK(marks_half IS NULL OR typeof(marks_half)='integer' AND marks_half>=0),
  PRIMARY KEY(answer_id,part_key,ordinal),
  FOREIGN KEY(answer_id,question_id,question_revision) REFERENCES cp_answer_versions(id,question_id,question_revision),
  FOREIGN KEY(question_id,question_revision,part_key) REFERENCES cp_question_parts(question_id,revision,part_key)
);
CREATE TRIGGER cp_answer_keep BEFORE UPDATE ON cp_answer_versions
WHEN OLD.state='published' BEGIN SELECT RAISE(ABORT,'Published answer revision is immutable'); END;
CREATE TRIGGER cp_answer_keep_delete BEFORE DELETE ON cp_answer_versions
WHEN OLD.state='published' BEGIN SELECT RAISE(ABORT,'Published answer revision is immutable'); END;

CREATE TABLE cp_question_academic_links (
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  taxonomy_revision_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  relation TEXT NOT NULL CHECK(relation IN ('topic','concept')),
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1)),
  PRIMARY KEY(question_id,question_revision,taxonomy_revision_id,node_id),
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision),
  FOREIGN KEY(taxonomy_revision_id,node_id) REFERENCES cp_taxonomy_memberships(revision_id,node_id),
  CHECK(relation='topic' OR is_primary=0)
);
CREATE UNIQUE INDEX cp_primary_topic ON cp_question_academic_links(question_id,question_revision,taxonomy_revision_id) WHERE is_primary=1;
CREATE INDEX cp_academic_question_lookup ON cp_question_academic_links(taxonomy_revision_id,node_id,question_id,question_revision);

CREATE TABLE cp_question_families (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT NOT NULL
);
CREATE TABLE cp_question_family_members (
  family_id TEXT NOT NULL REFERENCES cp_question_families(id),
  question_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  PRIMARY KEY(family_id,question_id)
);
CREATE INDEX cp_question_family_reverse ON cp_question_family_members(question_id,family_id);
CREATE TABLE cp_question_relationships (
  left_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  right_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  kind TEXT NOT NULL CHECK(kind IN ('numeric_variant','wording_variant','related_concept')),
  review_state TEXT NOT NULL CHECK(review_state IN ('suggested','verified','rejected')),
  PRIMARY KEY(left_id,right_id,kind),
  CHECK(left_id<right_id)
);

CREATE TABLE cp_classification_rule_versions (
  rule_key TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>0),
  settings TEXT NOT NULL CHECK(json_valid(settings) AND json_type(settings)='object'),
  PRIMARY KEY(rule_key,revision)
);
CREATE TRIGGER cp_classification_rules_keep BEFORE UPDATE ON cp_classification_rule_versions BEGIN SELECT RAISE(ABORT,'Classification rule versions are immutable'); END;
CREATE TRIGGER cp_classification_rules_keep_delete BEFORE DELETE ON cp_classification_rule_versions BEGIN SELECT RAISE(ABORT,'Classification rule versions are immutable'); END;
CREATE TABLE cp_question_classifications (
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  rule_key TEXT NOT NULL,
  rule_revision INTEGER NOT NULL,
  attempt_id TEXT NOT NULL REFERENCES cp_attempt_keys(id),
  score INTEGER NOT NULL CHECK(typeof(score)='integer' AND score BETWEEN 0 AND 100),
  factors TEXT NOT NULL CHECK(json_valid(factors) AND json_type(factors)='object'),
  review_state TEXT NOT NULL CHECK(review_state IN ('pending','verified','rejected')),
  PRIMARY KEY(question_id,question_revision,rule_key,rule_revision,attempt_id),
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision),
  FOREIGN KEY(rule_key,rule_revision) REFERENCES cp_classification_rule_versions(rule_key,revision)
);
CREATE INDEX cp_classification_ranking ON cp_question_classifications(attempt_id,rule_key,rule_revision,review_state,score DESC);
CREATE TABLE cp_question_applicability (
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  attempt_id TEXT NOT NULL REFERENCES cp_attempt_keys(id),
  status TEXT NOT NULL CHECK(status IN ('applicable','amendment_required','historical_only','pending','outside_syllabus')),
  statutory_effective_date TEXT,
  evidence_url TEXT,
  PRIMARY KEY(question_id,question_revision,attempt_id),
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision),
  CHECK(status NOT IN ('applicable','amendment_required') OR evidence_url IS NOT NULL)
);
CREATE INDEX cp_eligible_questions ON cp_question_applicability(attempt_id,status,question_id,question_revision);

CREATE TABLE cp_content_reviews (
  id TEXT PRIMARY KEY NOT NULL,
  file_id TEXT REFERENCES cp_document_files(id),
  occurrence_id TEXT REFERENCES cp_question_occurrences(id),
  answer_id TEXT REFERENCES cp_answer_versions(id),
  reviewer_id TEXT REFERENCES app_users(user_id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK(decision IN ('approved','changes_requested','rejected')),
  evidence TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK((file_id IS NOT NULL)+(occurrence_id IS NOT NULL)+(answer_id IS NOT NULL)=1)
);
CREATE INDEX cp_reviews_file ON cp_content_reviews(file_id,created_at);
CREATE INDEX cp_reviews_occurrence ON cp_content_reviews(occurrence_id,created_at);
CREATE INDEX cp_reviews_answer ON cp_content_reviews(answer_id,created_at);

CREATE TABLE cp_practice_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK(state IN ('active','paused','completed','abandoned')),
  target_attempt_id TEXT REFERENCES cp_attempt_keys(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(id,user_id)
);
CREATE INDEX cp_practice_owner ON cp_practice_sessions(user_id,created_at DESC);
CREATE TABLE cp_practice_session_items (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal>0),
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  UNIQUE(session_id,ordinal),
  UNIQUE(id,user_id),
  FOREIGN KEY(session_id,user_id) REFERENCES cp_practice_sessions(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision)
);
CREATE TABLE cp_question_attempts (
  id TEXT PRIMARY KEY NOT NULL,
  item_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  request_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('response','reveal')),
  response_json TEXT CHECK(json_valid(response_json)),
  awarded_half INTEGER CHECK(awarded_half IS NULL OR typeof(awarded_half)='integer' AND awarded_half>=0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id,request_key),
  FOREIGN KEY(item_id,user_id) REFERENCES cp_practice_session_items(id,user_id) ON DELETE CASCADE,
  CHECK((kind='reveal' AND response_json IS NULL AND awarded_half IS NULL) OR (kind='response' AND response_json IS NOT NULL))
);
CREATE INDEX cp_question_attempt_item ON cp_question_attempts(item_id,created_at);
CREATE TABLE cp_question_bookmarks (
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id,question_id)
);
CREATE UNIQUE INDEX cp_existing_note_owner_key ON notes(id,user_id);
CREATE TABLE cp_question_note_links (
  note_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  question_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  PRIMARY KEY(note_id,question_id),
  FOREIGN KEY(note_id,user_id) REFERENCES notes(id,user_id) ON DELETE CASCADE
);
CREATE TABLE cp_question_revision_queue (
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES cp_question_masters(id),
  due_at_ms INTEGER NOT NULL CHECK(typeof(due_at_ms)='integer' AND due_at_ms>=0),
  state TEXT NOT NULL CHECK(state IN ('scheduled','completed','dismissed')),
  PRIMARY KEY(user_id,question_id)
);
CREATE INDEX cp_revision_due ON cp_question_revision_queue(user_id,state,due_at_ms);
CREATE TABLE cp_topic_mastery (
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  taxonomy_revision_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  evaluated_count INTEGER NOT NULL CHECK(typeof(evaluated_count)='integer' AND evaluated_count>=0),
  correct_count INTEGER NOT NULL CHECK(typeof(correct_count)='integer' AND correct_count BETWEEN 0 AND evaluated_count),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(user_id,taxonomy_revision_id,node_id),
  FOREIGN KEY(taxonomy_revision_id,node_id) REFERENCES cp_taxonomy_memberships(revision_id,node_id)
);

CREATE TABLE cp_test_templates (
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>0),
  title TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK(typeof(duration_minutes)='integer' AND duration_minutes>0),
  blueprint TEXT NOT NULL CHECK(json_valid(blueprint) AND json_type(blueprint)='object'),
  PRIMARY KEY(id,revision)
);
CREATE TRIGGER cp_test_template_keep BEFORE UPDATE ON cp_test_templates BEGIN SELECT RAISE(ABORT,'Test template revisions are immutable'); END;
CREATE TABLE cp_test_papers (
  test_id TEXT PRIMARY KEY NOT NULL REFERENCES centre_tests(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  template_revision INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','frozen')),
  FOREIGN KEY(template_id,template_revision) REFERENCES cp_test_templates(id,revision)
);
CREATE TABLE cp_test_paper_items (
  test_id TEXT NOT NULL REFERENCES cp_test_papers(test_id),
  item_key TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK(typeof(ordinal)='integer' AND ordinal>0),
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  answer_id TEXT NOT NULL,
  marks_half INTEGER NOT NULL CHECK(marks_half IS NULL OR typeof(marks_half)='integer' AND marks_half>0),
  PRIMARY KEY(test_id,item_key),
  UNIQUE(test_id,ordinal),
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision),
  FOREIGN KEY(answer_id,question_id,question_revision) REFERENCES cp_answer_versions(id,question_id,question_revision)
);
CREATE TRIGGER cp_test_paper_keep BEFORE UPDATE ON cp_test_papers
WHEN OLD.state='frozen' BEGIN SELECT RAISE(ABORT,'Frozen test paper is immutable'); END;
CREATE TRIGGER cp_test_paper_keep_delete BEFORE DELETE ON cp_test_papers
WHEN OLD.state='frozen' BEGIN SELECT RAISE(ABORT,'Frozen test paper is immutable'); END;
CREATE TRIGGER cp_test_paper_begin_draft BEFORE INSERT ON cp_test_papers
WHEN NEW.state<>'draft' BEGIN SELECT RAISE(ABORT,'Test paper must begin as draft'); END;
CREATE TRIGGER cp_test_freeze_verified BEFORE UPDATE OF state ON cp_test_papers
WHEN NEW.state='frozen' AND (NEW.test_id<>OLD.test_id OR
  NOT EXISTS(SELECT 1 FROM cp_test_paper_items WHERE test_id=OLD.test_id) OR
  EXISTS(SELECT 1 FROM cp_test_paper_items i
    JOIN question_versions q ON (q.question_id,q.revision)=(i.question_id,i.question_revision)
    JOIN cp_answer_versions a ON a.id=i.answer_id
    WHERE i.test_id=OLD.test_id AND (q.state<>'published' OR a.state<>'published')))
BEGIN SELECT RAISE(ABORT,'Test paper requires published questions and answers'); END;
CREATE TRIGGER cp_test_centre_keep BEFORE UPDATE OF items,duration ON centre_tests
WHEN EXISTS(SELECT 1 FROM cp_test_papers WHERE test_id=OLD.id AND state='frozen')
BEGIN SELECT RAISE(ABORT,'Frozen test definition is immutable'); END;

CREATE UNIQUE INDEX cp_centre_attempt_owner_test_key ON centre_attempts(id,user_id,test_id);
CREATE TABLE cp_test_responses (
  attempt_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  item_key TEXT NOT NULL,
  response_json TEXT NOT NULL CHECK(json_valid(response_json)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(typeof(revision)='integer' AND revision>0),
  PRIMARY KEY(attempt_id,item_key),
  FOREIGN KEY(attempt_id,user_id,test_id) REFERENCES centre_attempts(id,user_id,test_id) ON DELETE CASCADE,
  FOREIGN KEY(test_id,item_key) REFERENCES cp_test_paper_items(test_id,item_key)
);
CREATE TABLE cp_test_results (
  attempt_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  awarded_half INTEGER NOT NULL CHECK(awarded_half IS NULL OR typeof(awarded_half)='integer' AND awarded_half>=0),
  available_half INTEGER NOT NULL CHECK(typeof(available_half)='integer' AND available_half>=awarded_half),
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','released')),
  released_at_ms INTEGER,
  FOREIGN KEY(attempt_id,user_id,test_id) REFERENCES centre_attempts(id,user_id,test_id) ON DELETE CASCADE,
  CHECK((state='released')=(released_at_ms IS NOT NULL)),
  CHECK(released_at_ms IS NULL OR (typeof(released_at_ms)='integer' AND released_at_ms>=0))
);
CREATE INDEX cp_test_results_owner ON cp_test_results(user_id,state,released_at_ms);

CREATE TABLE cp_academic_content_reports (
  id TEXT PRIMARY KEY NOT NULL,
  reporter_id TEXT REFERENCES app_users(user_id) ON DELETE SET NULL,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  reason TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('open','resolved','dismissed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(question_id,question_revision) REFERENCES question_versions(question_id,revision)
);
CREATE INDEX cp_academic_report_state ON cp_academic_content_reports(state,created_at);
CREATE TABLE cp_publication_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  document_id TEXT NOT NULL REFERENCES cp_source_documents(id),
  input_file_id TEXT NOT NULL REFERENCES cp_document_files(id),
  template_version TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','running','needs_review','complete','failed')),
  output_file_id TEXT REFERENCES cp_document_files(id),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(document_id,input_file_id,template_version),
  CHECK(state<>'complete' OR output_file_id IS NOT NULL)
);
CREATE INDEX cp_publication_poll ON cp_publication_jobs(state,updated_at);

-- Deliberate allowlist: legacy revision JSON can contain solutions and rubrics.
CREATE VIEW cp_public_question_headers AS
  SELECT question_id,revision,level,subject,chapter,scheme,title,marks_half
  FROM question_versions WHERE state='published';
CREATE VIEW cp_public_question_parts AS
  SELECT p.question_id,p.revision,p.part_key,p.parent_key,p.label,p.ordinal,p.choice_group,p.marks_half,
    p.prompt_blocks,s.prompt_blocks AS scenario_blocks
  FROM cp_question_parts p
  JOIN cp_public_question_headers h ON (h.question_id,h.revision)=(p.question_id,p.revision)
  LEFT JOIN cp_case_versions s ON (s.scenario_id,s.revision)=(p.scenario_id,p.scenario_revision) AND s.state='published';
CREATE VIEW cp_public_mcq_options AS
  SELECT o.question_id,o.revision,o.part_key,o.option_key,o.original_label,o.ordinal,o.prompt_blocks
  FROM cp_mcq_options o
  JOIN cp_public_question_parts p ON (p.question_id,p.revision,p.part_key)=(o.question_id,o.revision,o.part_key);

CREATE TRIGGER cp_taxonomy_revisions_guard_update BEFORE UPDATE ON cp_taxonomy_revisions
WHEN OLD.state='published'
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_revisions_guard_delete BEFORE DELETE ON cp_taxonomy_revisions
WHEN OLD.state='published'
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_memberships_guard_insert BEFORE INSERT ON cp_taxonomy_memberships
WHEN EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=NEW.revision_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_memberships_guard_update BEFORE UPDATE ON cp_taxonomy_memberships
WHEN (EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=OLD.revision_id AND state='published')) OR (EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=NEW.revision_id AND state='published'))
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_memberships_guard_delete BEFORE DELETE ON cp_taxonomy_memberships
WHEN EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=OLD.revision_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_aliases_guard_insert BEFORE INSERT ON cp_taxonomy_aliases
WHEN EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=NEW.revision_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_aliases_guard_update BEFORE UPDATE ON cp_taxonomy_aliases
WHEN (EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=OLD.revision_id AND state='published')) OR (EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=NEW.revision_id AND state='published'))
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_taxonomy_aliases_guard_delete BEFORE DELETE ON cp_taxonomy_aliases
WHEN EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=OLD.revision_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published taxonomy is immutable'); END;

CREATE TRIGGER cp_question_parts_guard_insert BEFORE INSERT ON cp_question_parts
WHEN EXISTS(SELECT 1 FROM question_versions WHERE question_id=NEW.question_id AND revision=NEW.revision AND state='published')
BEGIN SELECT RAISE(ABORT,'Published prompt is immutable'); END;

CREATE TRIGGER cp_question_parts_guard_update BEFORE UPDATE ON cp_question_parts
WHEN (EXISTS(SELECT 1 FROM question_versions WHERE question_id=OLD.question_id AND revision=OLD.revision AND state='published')) OR (EXISTS(SELECT 1 FROM question_versions WHERE question_id=NEW.question_id AND revision=NEW.revision AND state='published'))
BEGIN SELECT RAISE(ABORT,'Published prompt is immutable'); END;

CREATE TRIGGER cp_question_parts_guard_delete BEFORE DELETE ON cp_question_parts
WHEN EXISTS(SELECT 1 FROM question_versions WHERE question_id=OLD.question_id AND revision=OLD.revision AND state='published')
BEGIN SELECT RAISE(ABORT,'Published prompt is immutable'); END;

CREATE TRIGGER cp_mcq_options_guard_insert BEFORE INSERT ON cp_mcq_options
WHEN EXISTS(SELECT 1 FROM question_versions WHERE question_id=NEW.question_id AND revision=NEW.revision AND state='published')
BEGIN SELECT RAISE(ABORT,'Published options are immutable'); END;

CREATE TRIGGER cp_mcq_options_guard_update BEFORE UPDATE ON cp_mcq_options
WHEN (EXISTS(SELECT 1 FROM question_versions WHERE question_id=OLD.question_id AND revision=OLD.revision AND state='published')) OR (EXISTS(SELECT 1 FROM question_versions WHERE question_id=NEW.question_id AND revision=NEW.revision AND state='published'))
BEGIN SELECT RAISE(ABORT,'Published options are immutable'); END;

CREATE TRIGGER cp_mcq_options_guard_delete BEFORE DELETE ON cp_mcq_options
WHEN EXISTS(SELECT 1 FROM question_versions WHERE question_id=OLD.question_id AND revision=OLD.revision AND state='published')
BEGIN SELECT RAISE(ABORT,'Published options are immutable'); END;

CREATE TRIGGER cp_answer_keys_guard_insert BEFORE INSERT ON cp_answer_keys
WHEN EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=NEW.answer_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published answer key is immutable'); END;

CREATE TRIGGER cp_answer_keys_guard_update BEFORE UPDATE ON cp_answer_keys
WHEN (EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=OLD.answer_id AND state='published')) OR (EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=NEW.answer_id AND state='published'))
BEGIN SELECT RAISE(ABORT,'Published answer key is immutable'); END;

CREATE TRIGGER cp_answer_keys_guard_delete BEFORE DELETE ON cp_answer_keys
WHEN EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=OLD.answer_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published answer key is immutable'); END;

CREATE TRIGGER cp_marking_rubrics_guard_insert BEFORE INSERT ON cp_marking_rubrics
WHEN EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=NEW.answer_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published rubric is immutable'); END;

CREATE TRIGGER cp_marking_rubrics_guard_update BEFORE UPDATE ON cp_marking_rubrics
WHEN (EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=OLD.answer_id AND state='published')) OR (EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=NEW.answer_id AND state='published'))
BEGIN SELECT RAISE(ABORT,'Published rubric is immutable'); END;

CREATE TRIGGER cp_marking_rubrics_guard_delete BEFORE DELETE ON cp_marking_rubrics
WHEN EXISTS(SELECT 1 FROM cp_answer_versions WHERE id=OLD.answer_id AND state='published')
BEGIN SELECT RAISE(ABORT,'Published rubric is immutable'); END;

CREATE TRIGGER cp_test_paper_items_guard_insert BEFORE INSERT ON cp_test_paper_items
WHEN EXISTS(SELECT 1 FROM cp_test_papers WHERE test_id=NEW.test_id AND state='frozen')
BEGIN SELECT RAISE(ABORT,'Frozen test items are immutable'); END;

CREATE TRIGGER cp_test_paper_items_guard_update BEFORE UPDATE ON cp_test_paper_items
WHEN (EXISTS(SELECT 1 FROM cp_test_papers WHERE test_id=OLD.test_id AND state='frozen')) OR (EXISTS(SELECT 1 FROM cp_test_papers WHERE test_id=NEW.test_id AND state='frozen'))
BEGIN SELECT RAISE(ABORT,'Frozen test items are immutable'); END;

CREATE TRIGGER cp_test_paper_items_guard_delete BEFORE DELETE ON cp_test_paper_items
WHEN EXISTS(SELECT 1 FROM cp_test_papers WHERE test_id=OLD.test_id AND state='frozen')
BEGIN SELECT RAISE(ABORT,'Frozen test items are immutable'); END;

CREATE TRIGGER cp_taxonomy_revisions_new_draft BEFORE INSERT ON cp_taxonomy_revisions
WHEN NEW.state<>'draft'
BEGIN SELECT RAISE(ABORT,'Taxonomy revision must begin as draft'); END;

CREATE TRIGGER cp_answer_versions_new_draft BEFORE INSERT ON cp_answer_versions
WHEN NEW.state<>'draft'
BEGIN SELECT RAISE(ABORT,'Answer version must begin as draft'); END;

CREATE TRIGGER cp_question_publish_cases BEFORE UPDATE OF state ON question_versions
WHEN NEW.state='published' AND EXISTS(
  SELECT 1 FROM cp_question_parts p JOIN cp_case_versions c ON (c.scenario_id,c.revision)=(p.scenario_id,p.scenario_revision)
  WHERE (p.question_id,p.revision)=(OLD.question_id,OLD.revision) AND c.state<>'published')
BEGIN SELECT RAISE(ABORT,'Publish referenced shared cases first'); END;

CREATE TRIGGER cp_answer_publish_question BEFORE UPDATE OF state ON cp_answer_versions
WHEN NEW.state='published' AND NOT EXISTS(
  SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(NEW.question_id,NEW.question_revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Publish question revision first'); END;

CREATE TRIGGER cp_answer_source_insert BEFORE INSERT ON cp_answer_versions
WHEN NEW.official_file_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM cp_document_files f WHERE f.id=NEW.official_file_id AND f.role='original')
BEGIN SELECT RAISE(ABORT,'Answer provenance must reference an original file'); END;

CREATE TRIGGER cp_taxonomy_scheme_insert BEFORE INSERT ON cp_taxonomy_revisions
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.scheme_node_id AND n.kind='scheme')
BEGIN SELECT RAISE(ABORT,'Revision must belong to a scheme'); END;

CREATE TRIGGER cp_attempt_scheme_insert BEFORE INSERT ON cp_attempt_keys
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.scheme_node_id AND n.kind='scheme')
BEGIN SELECT RAISE(ABORT,'Attempt must belong to a scheme'); END;

CREATE TRIGGER cp_document_paper_insert BEFORE INSERT ON cp_source_documents
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.paper_node_id AND n.kind='paper')
BEGIN SELECT RAISE(ABORT,'Document requires a paper node'); END;

CREATE TRIGGER cp_topic_kind_insert BEFORE INSERT ON cp_question_academic_links
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.node_id AND
  ((NEW.relation='topic' AND n.kind IN ('topic','subtopic')) OR (NEW.relation='concept' AND n.kind='concept')))
BEGIN SELECT RAISE(ABORT,'Invalid topic or concept link'); END;

CREATE TRIGGER cp_mastery_kind_insert BEFORE INSERT ON cp_topic_mastery
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.node_id AND n.kind IN ('topic','subtopic'))
BEGIN SELECT RAISE(ABORT,'Mastery requires a topic'); END;

CREATE TRIGGER cp_response_open_insert BEFORE INSERT ON cp_test_responses
WHEN NOT EXISTS(
  SELECT 1 FROM centre_attempts a JOIN cp_test_papers p ON p.test_id=a.test_id
  WHERE (a.id,a.user_id,a.test_id)=(NEW.attempt_id,NEW.user_id,NEW.test_id)
    AND p.state='frozen' AND a.submitted_at IS NULL AND a.deadline>unixepoch('subsec')*1000)
BEGIN SELECT RAISE(ABORT,'Test response closed or stale'); END;

CREATE TRIGGER cp_result_submitted_insert BEFORE INSERT ON cp_test_results
WHEN NOT EXISTS(
  SELECT 1 FROM centre_attempts a JOIN cp_test_papers p ON p.test_id=a.test_id
  WHERE (a.id,a.user_id,a.test_id)=(NEW.attempt_id,NEW.user_id,NEW.test_id)
  AND a.submitted_at IS NOT NULL AND p.state='frozen')
BEGIN SELECT RAISE(ABORT,'Result requires submitted attempt'); END;

CREATE TRIGGER cp_publication_files_insert BEFORE INSERT ON cp_publication_jobs
WHEN NOT EXISTS(
  SELECT 1 FROM cp_document_files f WHERE f.id=NEW.input_file_id AND f.document_id=NEW.document_id AND f.role='original')
  OR (NEW.output_file_id IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
    WHERE f.id=NEW.output_file_id AND f.document_id=NEW.document_id AND f.role='edition'
      AND f.derived_from_file_id=NEW.input_file_id AND d.rights_state='authorized'))
BEGIN SELECT RAISE(ABORT,'Publication requires an authorized edition derived from the original'); END;

CREATE TRIGGER cp_answer_source_update BEFORE UPDATE ON cp_answer_versions
WHEN NEW.official_file_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM cp_document_files f WHERE f.id=NEW.official_file_id AND f.role='original')
BEGIN SELECT RAISE(ABORT,'Answer provenance must reference an original file'); END;

CREATE TRIGGER cp_taxonomy_scheme_update BEFORE UPDATE ON cp_taxonomy_revisions
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.scheme_node_id AND n.kind='scheme')
BEGIN SELECT RAISE(ABORT,'Revision must belong to a scheme'); END;

CREATE TRIGGER cp_attempt_scheme_update BEFORE UPDATE ON cp_attempt_keys
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.scheme_node_id AND n.kind='scheme')
BEGIN SELECT RAISE(ABORT,'Attempt must belong to a scheme'); END;

CREATE TRIGGER cp_document_paper_update BEFORE UPDATE ON cp_source_documents
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.paper_node_id AND n.kind='paper')
BEGIN SELECT RAISE(ABORT,'Document requires a paper node'); END;

CREATE TRIGGER cp_topic_kind_update BEFORE UPDATE ON cp_question_academic_links
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.node_id AND
  ((NEW.relation='topic' AND n.kind IN ('topic','subtopic')) OR (NEW.relation='concept' AND n.kind='concept')))
BEGIN SELECT RAISE(ABORT,'Invalid topic or concept link'); END;

CREATE TRIGGER cp_mastery_kind_update BEFORE UPDATE ON cp_topic_mastery
WHEN NOT EXISTS(
  SELECT 1 FROM cp_taxonomy_nodes n WHERE n.id=NEW.node_id AND n.kind IN ('topic','subtopic'))
BEGIN SELECT RAISE(ABORT,'Mastery requires a topic'); END;

CREATE TRIGGER cp_response_open_update BEFORE UPDATE ON cp_test_responses
WHEN NOT EXISTS(
  SELECT 1 FROM centre_attempts a JOIN cp_test_papers p ON p.test_id=a.test_id
  WHERE (a.id,a.user_id,a.test_id)=(NEW.attempt_id,NEW.user_id,NEW.test_id)
    AND p.state='frozen' AND a.submitted_at IS NULL AND a.deadline>unixepoch('subsec')*1000) OR (OLD.attempt_id,OLD.user_id,OLD.test_id,OLD.item_key)<>(NEW.attempt_id,NEW.user_id,NEW.test_id,NEW.item_key) OR NEW.revision<>OLD.revision+1
BEGIN SELECT RAISE(ABORT,'Test response closed or stale'); END;

CREATE TRIGGER cp_result_submitted_update BEFORE UPDATE ON cp_test_results
WHEN NOT EXISTS(
  SELECT 1 FROM centre_attempts a JOIN cp_test_papers p ON p.test_id=a.test_id
  WHERE (a.id,a.user_id,a.test_id)=(NEW.attempt_id,NEW.user_id,NEW.test_id)
  AND a.submitted_at IS NOT NULL AND p.state='frozen')
BEGIN SELECT RAISE(ABORT,'Result requires submitted attempt'); END;

CREATE TRIGGER cp_publication_files_update BEFORE UPDATE ON cp_publication_jobs
WHEN NOT EXISTS(
  SELECT 1 FROM cp_document_files f WHERE f.id=NEW.input_file_id AND f.document_id=NEW.document_id AND f.role='original')
  OR (NEW.output_file_id IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
    WHERE f.id=NEW.output_file_id AND f.document_id=NEW.document_id AND f.role='edition'
      AND f.derived_from_file_id=NEW.input_file_id AND d.rights_state='authorized'))
BEGIN SELECT RAISE(ABORT,'Publication requires an authorized edition derived from the original'); END;

CREATE TRIGGER cp_result_released_keep BEFORE UPDATE ON cp_test_results
WHEN OLD.state='released'
BEGIN SELECT RAISE(ABORT,'Released result is immutable'); END;

CREATE TRIGGER cp_edition_from_original BEFORE INSERT ON cp_document_files
WHEN NEW.role<>'original' AND NOT EXISTS(
  SELECT 1 FROM cp_document_files f WHERE f.id=NEW.derived_from_file_id AND f.document_id=NEW.document_id AND f.role='original')
BEGIN SELECT RAISE(ABORT,'Derivative must point to the same document original'); END;

CREATE TRIGGER cp_practice_pin_published BEFORE INSERT ON cp_practice_session_items
WHEN NOT EXISTS(
  SELECT 1 FROM question_versions q WHERE (q.question_id,q.revision)=(NEW.question_id,NEW.question_revision) AND q.state='published')
BEGIN SELECT RAISE(ABORT,'Practice item requires a published question'); END;

CREATE TRIGGER cp_practice_pin_keep BEFORE UPDATE ON cp_practice_session_items
WHEN (OLD.question_id,OLD.question_revision,OLD.session_id,OLD.user_id)<>(NEW.question_id,NEW.question_revision,NEW.session_id,NEW.user_id)
BEGIN SELECT RAISE(ABORT,'Practice question pin and owner are immutable'); END;

-- Source identity remains stable after the first file has been registered.
CREATE TRIGGER cp_document_identity_keep BEFORE UPDATE ON cp_source_documents
WHEN EXISTS(SELECT 1 FROM cp_document_files WHERE document_id=OLD.id)
  AND (OLD.identity_key IS NOT NEW.identity_key OR OLD.taxonomy_revision_id IS NOT NEW.taxonomy_revision_id
    OR OLD.paper_node_id IS NOT NEW.paper_node_id OR OLD.scheme_node_id IS NOT NEW.scheme_node_id
    OR OLD.attempt_id IS NOT NEW.attempt_id OR OLD.source_type IS NOT NEW.source_type
    OR OLD.original_designation IS NOT NEW.original_designation OR OLD.original_paper_label IS NOT NEW.original_paper_label
    OR OLD.series_number IS NOT NEW.series_number OR OLD.series_status IS NOT NEW.series_status)
BEGIN SELECT RAISE(ABORT,'Original document identity is immutable'); END;

CREATE TRIGGER cp_section_keep_with_verified_occurrences BEFORE UPDATE ON cp_document_sections
WHEN EXISTS(SELECT 1 FROM cp_question_occurrences
  WHERE original_file_id=OLD.file_id AND section_key=OLD.section_key AND verification_state='verified')
BEGIN SELECT RAISE(ABORT,'Verified occurrence section is immutable'); END;

CREATE TRIGGER cp_occurrence_section_insert BEFORE INSERT ON cp_question_occurrences
WHEN NEW.section_key IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM cp_document_sections s
  WHERE (s.file_id,s.section_key)=(NEW.original_file_id,NEW.section_key)
    AND NEW.pdf_page BETWEEN s.first_page AND s.last_page)
BEGIN SELECT RAISE(ABORT,'Occurrence page is outside its original section'); END;

CREATE TRIGGER cp_occurrence_section_update BEFORE UPDATE OF original_file_id,section_key,pdf_page ON cp_question_occurrences
WHEN NEW.section_key IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM cp_document_sections s
  WHERE (s.file_id,s.section_key)=(NEW.original_file_id,NEW.section_key)
    AND NEW.pdf_page BETWEEN s.first_page AND s.last_page)
BEGIN SELECT RAISE(ABORT,'Occurrence page is outside its original section'); END;

CREATE TRIGGER cp_taxonomy_node_kind_keep BEFORE UPDATE OF id,kind ON cp_taxonomy_nodes
BEGIN SELECT RAISE(ABORT,'Taxonomy node identity and kind are immutable'); END;

-- Attempt and archival metadata remain distinct from statutory eligibility.
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0109','Phase 1.03 relational academic repository foundation','ca-progress-phase-1-03');
