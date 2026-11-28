import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {readCuratedCsv} from '../lib/resources/curated-import.ts';

const sql = name => readFileSync(new URL('../d1/migrations/' + name, import.meta.url), 'utf8');

test('spreadsheet import handles BOM, commas, escaped quotes and line breaks', () => {
  const [row] = readCuratedCsv('\uFEFFpaper,title,subject\r\npaper.pdf,"Revision, ""May""","Advanced\r\nAccounting"\r\n');
  assert.deepEqual(row, {paper:'paper.pdf',title:'Revision, "May"',subject:'Advanced\nAccounting'});
  assert.throws(() => readCuratedCsv('paper,paper\na,b'), /unique column/);
  assert.throws(() => readCuratedCsv('paper,title\na,"broken'), /quotes/);
});

test('archive migration preserves records and snapshots replaced files and status', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys=ON; CREATE TABLE _ca_schema_migrations(version TEXT PRIMARY KEY,description TEXT,source_freeze_commit TEXT);');
    db.exec(sql('0099_curated_resource_library.sql'));
    db.exec(`INSERT INTO curated_resources(id,level,title,subject,year,session,category,scheme,state,paper_key,paper_hash,updated_by,updated_at)
      VALUES('sample','intermediate','Accounting Paper','Advanced Accounting',2026,'May','pyq','New scheme','published','old.pdf','old','admin','v1');`);
    db.exec(sql('0107_curated_archive_controls.sql'));
    assert.equal(db.prepare('SELECT state FROM curated_resources').get().state,'published');
    db.exec("UPDATE curated_resources SET paper_key='new.pdf',state='draft',updated_at='v2' WHERE id='sample' AND updated_at='v1';");
    const previous = JSON.parse(db.prepare("SELECT snapshot FROM curated_resource_history WHERE version='v1'").get().snapshot);
    assert.equal(previous.paper_key,'old.pdf');
    assert.equal(previous.state,'published');
    assert.equal(db.prepare('SELECT paper_key FROM curated_resources').get().paper_key,'new.pdf');
    db.exec(`INSERT INTO curated_archive_coverage VALUES ('intermediate','Advanced Accounting',2026,'May','pyq','New scheme','answer','never_issued','admin','v2');`);
    assert.throws(() => db.exec("UPDATE curated_archive_coverage SET status='available'"), /CHECK constraint/);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally {
    db.close();
  }
});
