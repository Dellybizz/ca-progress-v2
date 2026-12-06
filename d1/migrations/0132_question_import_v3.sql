CREATE TABLE cp_question_import_metadata_v3 (
 question_id TEXT NOT NULL, revision INTEGER NOT NULL,
 paper_json TEXT NOT NULL CHECK(json_valid(paper_json)), section_json TEXT NOT NULL CHECK(json_valid(section_json)),
 assessment_json TEXT NOT NULL CHECK(json_valid(assessment_json)), academic_links_json TEXT NOT NULL CHECK(json_valid(academic_links_json)),
 PRIMARY KEY(question_id,revision), FOREIGN KEY(question_id,revision) REFERENCES cp_question_bank_versions(question_id,revision)
);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0132','Question import v3 metadata','schema-v3-question-bank');
