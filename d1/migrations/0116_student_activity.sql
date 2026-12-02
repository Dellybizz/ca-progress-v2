CREATE TABLE cp_student_activity (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  request_key TEXT NOT NULL,
  semantic_key TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('view','selection','submission','reveal','hint','skip','bookmark','note','confidence',
    'practice_started','practice_completed','test_started','test_submitted','evaluation','revision_completed','time_sample')),
  mode TEXT NOT NULL CHECK(mode IN ('practice','test')),
  session_id TEXT NOT NULL,
  item_key TEXT,
  question_id TEXT,
  question_revision INTEGER,
  submission_event_id TEXT,
  occurred_ms INTEGER NOT NULL CHECK(typeof(occurred_ms)='integer' AND occurred_ms>=0),
  details_json TEXT NOT NULL CHECK(json_valid(details_json) AND json_type(details_json)='object'),
  UNIQUE(user_id,request_key),
  UNIQUE(user_id,semantic_key),
  UNIQUE(event_id,user_id),
  CHECK((question_id IS NULL)=(question_revision IS NULL)),
  FOREIGN KEY(question_id,question_revision) REFERENCES cp_question_bank_versions(question_id,revision),
  FOREIGN KEY(submission_event_id,user_id) REFERENCES cp_student_activity(event_id,user_id) ON DELETE CASCADE
);
CREATE INDEX cp_student_activity_owner ON cp_student_activity(user_id,sequence);
CREATE INDEX cp_student_activity_question ON cp_student_activity(user_id,question_id,question_revision,occurred_ms,sequence);
CREATE TABLE cp_student_activity_voids (
  event_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  reason_code TEXT NOT NULL CHECK(reason_code IN ('student_request','incorrect_event','duplicate_import','privacy_request')),
  recorded_ms INTEGER NOT NULL,
  PRIMARY KEY(user_id,event_id),
  FOREIGN KEY(event_id,user_id) REFERENCES cp_student_activity(event_id,user_id) ON DELETE CASCADE
);
CREATE TRIGGER cp_student_activity_no_edit BEFORE UPDATE ON cp_student_activity
BEGIN SELECT RAISE(ABORT,'Activity events are immutable'); END;
CREATE TABLE cp_student_revision_rules (
  revision INTEGER PRIMARY KEY NOT NULL CHECK(revision>0),
  settings TEXT NOT NULL CHECK(json_valid(settings) AND json_type(settings)='object')
);
INSERT INTO cp_student_revision_rules VALUES(1,'{"intervalDays":[1,3,7,14],"masteredAfter":4}');
CREATE TRIGGER cp_student_revision_rules_no_edit BEFORE UPDATE ON cp_student_revision_rules
BEGIN SELECT RAISE(ABORT,'Revision rules are immutable'); END;
CREATE TRIGGER cp_student_revision_rules_no_delete BEFORE DELETE ON cp_student_revision_rules
BEGIN SELECT RAISE(ABORT,'Revision rules are immutable'); END;

CREATE TABLE cp_student_revision_schedule (
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  question_revision INTEGER NOT NULL,
  rule_revision INTEGER NOT NULL REFERENCES cp_student_revision_rules(revision),
  due_at_ms INTEGER NOT NULL,
  interval_days INTEGER NOT NULL CHECK(interval_days>0),
  snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json) AND json_type(snapshot_json)='object'),
  updated_ms INTEGER NOT NULL,
  PRIMARY KEY(user_id,question_id,question_revision,rule_revision),
  FOREIGN KEY(question_id,question_revision) REFERENCES cp_question_bank_versions(question_id,revision)
);
CREATE INDEX cp_student_revision_schedule_due ON cp_student_revision_schedule(user_id,rule_revision,due_at_ms);

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0116','Owned academic activity and revision rules','academic-phase-1');
