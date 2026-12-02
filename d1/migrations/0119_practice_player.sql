CREATE TABLE cp_practice_player_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  current_ordinal INTEGER NOT NULL DEFAULT 1 CHECK(current_ordinal>0),
  timer_started_ms INTEGER,
  elapsed_ms INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_ms>=0),
  FOREIGN KEY(session_id,user_id) REFERENCES cp_practice_sessions(id,user_id) ON DELETE CASCADE
);
CREATE TABLE cp_practice_player_items (
  item_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  selections_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(selections_json) AND json_type(selections_json)='object'),
  self_reported INTEGER NOT NULL DEFAULT 0 CHECK(self_reported IN (0,1)),
  skipped INTEGER NOT NULL DEFAULT 0 CHECK(skipped IN (0,1)),
  note_id TEXT,
  FOREIGN KEY(item_id,user_id) REFERENCES cp_practice_session_items(id,user_id) ON DELETE CASCADE
);
CREATE TABLE cp_practice_player_attachments (
  item_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  resource_id TEXT NOT NULL REFERENCES uploaded_resources(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK(ordinal>0),
  PRIMARY KEY(item_id,resource_id),
  FOREIGN KEY(item_id,user_id) REFERENCES cp_practice_session_items(id,user_id) ON DELETE CASCADE
);
CREATE INDEX cp_practice_player_attachments_owner ON cp_practice_player_attachments(item_id,user_id,ordinal);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0119','Owned practice player, private work links and independent completion','practice-phase-2-03');
