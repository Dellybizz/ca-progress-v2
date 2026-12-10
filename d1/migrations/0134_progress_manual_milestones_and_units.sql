-- Independent unit-level tracking. Retain all marks and attempts when students manually change a milestone.
CREATE TABLE progress_topic_state (
 user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
 completed_at TEXT,revision_1_at TEXT,revision_2_at TEXT,test_1_at TEXT,test_2_at TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,topic_id),
 CHECK(revision_1_at IS NULL OR completed_at IS NOT NULL),
 CHECK(revision_2_at IS NULL OR revision_1_at IS NOT NULL),
 CHECK(test_1_at IS NULL OR completed_at IS NOT NULL),
 CHECK(test_2_at IS NULL OR test_1_at IS NOT NULL)
);
CREATE TABLE progress_topic_events (
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,stage TEXT NOT NULL,action TEXT NOT NULL,
 previous_state TEXT NOT NULL CHECK(json_valid(previous_state)),new_state TEXT NOT NULL CHECK(json_valid(new_state)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX progress_topic_events_owner ON progress_topic_events(user_id,topic_id,created_at);
CREATE TABLE progress_batch_guard (id TEXT PRIMARY KEY,expected INTEGER NOT NULL,actual INTEGER NOT NULL,CHECK(expected=actual));
DROP TRIGGER IF EXISTS trg_phase4_test1_backed_progress_guard;
DROP TRIGGER IF EXISTS trg_phase4_test2_backed_progress_guard;
DROP TRIGGER IF EXISTS trg_phase5_test1_attempt_progress_guard;
DROP TRIGGER IF EXISTS trg_phase5_test2_attempt_progress_guard;
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-liabilities-as-as15',id,'as15','Employee Benefits','accounting_standard','AS 15','https://www.icai.org/post/19142',1
FROM chapters WHERE id='ch-int-advanced-accounting-2026-liabilities-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-liabilities-as-as29',id,'as29','Provisions, Contingent Liabilities and Contingent Assets','accounting_standard','AS 29','https://www.icai.org/post/19142',2
FROM chapters WHERE id='ch-int-advanced-accounting-2026-liabilities-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-items-impacting-fs-as-as4',id,'as4','Contingencies and Events Occurring After the Balance Sheet Date','accounting_standard','AS 4','https://www.icai.org/post/19142',1
FROM chapters WHERE id='ch-int-advanced-accounting-2026-items-impacting-fs-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-items-impacting-fs-as-as5',id,'as5','Net Profit or Loss for the Period, Prior Period Items and Changes in Accounting Policies','accounting_standard','AS 5','https://www.icai.org/post/19142',2
FROM chapters WHERE id='ch-int-advanced-accounting-2026-items-impacting-fs-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-items-impacting-fs-as-as11',id,'as11','The Effects of Changes in Foreign Exchange Rates','accounting_standard','AS 11','https://www.icai.org/post/19142',3
FROM chapters WHERE id='ch-int-advanced-accounting-2026-items-impacting-fs-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-items-impacting-fs-as-as22',id,'as22','Accounting for Taxes on Income','accounting_standard','AS 22','https://www.icai.org/post/19142',4
FROM chapters WHERE id='ch-int-advanced-accounting-2026-items-impacting-fs-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-revenue-as-as7',id,'as7','Construction Contracts','accounting_standard','AS 7','https://www.icai.org/post/19142',1
FROM chapters WHERE id='ch-int-advanced-accounting-2026-revenue-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-revenue-as-as9',id,'as9','Revenue Recognition','accounting_standard','AS 9','https://www.icai.org/post/19142',2
FROM chapters WHERE id='ch-int-advanced-accounting-2026-revenue-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-other-as-as12',id,'as12','Accounting for Government Grants','accounting_standard','AS 12','https://www.icai.org/post/19142',1
FROM chapters WHERE id='ch-int-advanced-accounting-2026-other-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-other-as-as14',id,'as14','Accounting for Amalgamations','accounting_standard','AS 14','https://www.icai.org/post/19142',2
FROM chapters WHERE id='ch-int-advanced-accounting-2026-other-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-consolidated-as-as21',id,'as21','Consolidated Financial Statements','accounting_standard','AS 21','https://www.icai.org/post/19142',1
FROM chapters WHERE id='ch-int-advanced-accounting-2026-consolidated-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-consolidated-as-as23',id,'as23','Accounting for Investments in Associates in Consolidated Financial Statements','accounting_standard','AS 23','https://www.icai.org/post/19142',2
FROM chapters WHERE id='ch-int-advanced-accounting-2026-consolidated-as';
INSERT OR IGNORE INTO topics(id,chapter_id,stable_key,title,topic_kind,unit_number,source_url,sort_order)
SELECT 'tp-int-advanced-accounting-2026-consolidated-as-as27',id,'as27','Financial Reporting of Interests in Joint Ventures','accounting_standard','AS 27','https://www.icai.org/post/19142',3
FROM chapters WHERE id='ch-int-advanced-accounting-2026-consolidated-as';
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0134','Independent manual milestones and unit progress','progress-preview-release');
