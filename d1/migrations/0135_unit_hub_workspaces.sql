-- Sub-unit workspaces are isolated by both user and canonical topic.
CREATE TABLE unit_workspace_preferences (
 user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
 understanding_level INTEGER CHECK(understanding_level BETWEEN 0 AND 100),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,topic_id)
);
CREATE TABLE unit_workspace_links (
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
 link_kind TEXT NOT NULL CHECK(link_kind IN ('useful','youtube','revision')),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 url TEXT NOT NULL CHECK(length(url) BETWEEN 8 AND 2048),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX unit_workspace_links_owner ON unit_workspace_links(user_id,topic_id,created_at);
CREATE TABLE unit_workspace_items (
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
 source_kind TEXT NOT NULL CHECK(source_kind IN ('personal_note','personal_file','community_note','community_resource')),
 source_id TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,topic_id,source_kind,source_id)
);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0135','Independent academic sub-unit hubs','unit-hub-release');
