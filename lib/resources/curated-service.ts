import 'server-only';
import { getD1RuntimeDatabase } from '@/lib/data/d1/client';
import { getResourceR2Bucket } from '@/lib/resources/r2';
import { coverageStatuses, resourceCategories, resourceLevels, type ArchiveCoverage, type CuratedResource, type CuratedRevision } from './curated-types';

const columns = 'id,level,title,subject,group_label,chapter,year,session,category,scheme,applicability,answer_key IS NOT NULL AS has_answer';
type AdminResource = CuratedResource & {state: string; updated_at: string; paper_key: string; answer_key: string | null; source_url: string | null; correction_id: string | null};
const db = getD1RuntimeDatabase;
const nextVersion = (previous?: string) => new Date(Math.max(Date.now(), (Date.parse(previous ?? '') || 0) + 1)).toISOString();

export async function listCuratedResources() {
  return (await db().prepare(`SELECT ${columns} ,source_url,CASE WHEN EXISTS (SELECT 1 FROM curated_resources AS correction WHERE correction.id=resource.correction_id AND correction.state='published') THEN correction_id END AS correction_id FROM curated_resources AS resource WHERE state='published' ORDER BY year DESC, session, title`).all<CuratedResource>()).results ?? [];
}

export async function listManagedResources() {
  return (await db().prepare(`SELECT ${columns},state,updated_at,paper_key,answer_key,source_url,correction_id FROM curated_resources ORDER BY year DESC,session,title`).all<AdminResource>()).results ?? [];
}

export function getCuratedResource(id: string, includeUnpublished = false) {
  return db().prepare(`SELECT ${columns},state,updated_at,paper_key,answer_key,source_url,correction_id FROM curated_resources WHERE id=?1 AND (state='published' OR ?2=1)`)
    .bind(id, Number(includeUnpublished)).first<AdminResource>();
}

function field(value: unknown, name: string, optional = false) {
  const result = typeof value === 'string' ? value.trim() : '';
  if ((!optional && !result) || result.length > 240) throw new Error(`Check the ${name} field.`);
  return result;
}

export type ResourceMetadata = Record<string, unknown>;

function metadata(input: ResourceMetadata) {
  const level = field(input.level, 'level');
  const category = field(input.category, 'category');
  const year = Number(input.year);
  if (!resourceLevels.some(item => item === level)) throw new Error('Choose a valid level.');
  if (!Object.hasOwn(resourceCategories, category)) throw new Error('Choose a valid category.');
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw new Error('Enter a valid year.');
  return [
    level, field(input.subject, 'subject'), field(input.group_label, 'group', true),
    field(input.chapter, 'chapter', true), year, field(input.session, 'session'), category,
    field(input.scheme, 'syllabus scheme'), field(input.applicability, 'applicability', true), field(input.title, 'title'),
  ];
}

async function readPdf(file: File) {
  if (file.size > 12 * 1024 * 1024) throw new Error('Each PDF must be 12 MiB or smaller.');
  const bytes = await file.arrayBuffer();
  const decoder = new TextDecoder();
  const trailer = decoder.decode(bytes.slice(-2048));
  if (decoder.decode(bytes.slice(0, 5)) !== '%PDF-' || !/%%EOF\s*$/.test(trailer)) throw new Error('Upload a valid PDF.');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return {bytes, hash, key: `curated-library/${crypto.randomUUID()}.pdf`};
}

export async function saveCuratedResource(input: ResourceMetadata, files: {paper?: File; answer?: File}, actor: string, id?: string, expectedVersion?: string) {
  const values = metadata(input);
  const database = db();
  const source = field(input.source_url, 'source URL', true);
  if (source) {
    const url = URL.parse(source);
    if (url?.protocol !== 'https:' || url.username || url.password) throw new Error('Enter a valid HTTPS source URL.');
  }
  const correction = field(input.correction_id, 'correction document', true);
  if (correction && (correction === id || !await getCuratedResource(correction, true))) {
    throw new Error('Choose a different correction document from the catalogue.');
  }
  const previous = id ? await getCuratedResource(id, true) : null;
  if (id && (!previous || previous.updated_at !== expectedVersion)) throw new Error('This resource changed. Refresh before editing.');
  if (!files.paper && !previous) throw new Error('Upload a question paper or primary PDF.');
  const paper = files.paper ? await readPdf(files.paper) : null;
  const answer = files.answer ? await readPdf(files.answer) : null;
  if (paper && answer && paper.hash === answer.hash) throw new Error('Choose a different PDF for the suggested answer.');
  const objects = [paper, answer].filter(item => item !== null);
  const bucket = objects.length ? getResourceR2Bucket() : null;
  const now = nextVersion(previous?.updated_at);
  const uploaded: string[] = [];
  try {
    for (const object of objects) {
      await bucket!.put(object.key, object.bytes, {httpMetadata: {contentType: 'application/pdf'}});
      uploaded.push(object.key);
    }
    if (previous) {
      const edited = await database.prepare(`UPDATE curated_resources SET level=?,subject=?,group_label=?,chapter=?,year=?,session=?,category=?,scheme=?,applicability=?,title=?,source_url=?,correction_id=?,
        paper_key=COALESCE(?,paper_key),paper_hash=COALESCE(?,paper_hash),answer_key=COALESCE(?,answer_key),answer_hash=COALESCE(?,answer_hash),state='draft',
        updated_by=?,updated_at=? WHERE id=? AND updated_at=? RETURNING id`)
        .bind(...values,source || null,correction || null,paper?.key ?? null,paper?.hash ?? null,answer?.key ?? null,answer?.hash ?? null,actor,now,previous.id,previous.updated_at).first();
      if (!edited) throw new Error('This resource changed. Refresh before editing.');
    } else {
      await database.prepare(`INSERT INTO curated_resources
        (level,subject,group_label,chapter,year,session,category,scheme,applicability,title,source_url,correction_id,id,state,paper_key,paper_hash,answer_key,answer_hash,updated_by,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?,?,?,?)`)
        .bind(...values,source || null,correction || null,crypto.randomUUID(),paper!.key,paper!.hash,answer?.key ?? null,answer?.hash ?? null,actor,now).run();
    }
  } catch (error) {
    await Promise.allSettled(uploaded.map(key => bucket!.delete(key)));
    if (error instanceof Error && /unique constraint/i.test(error.message)) throw new Error('A resource with this paper or catalog metadata already exists.');
    throw error;
  }
  // Historical snapshots retain their original PDF object keys.
}

export async function saveCuratedCover(id: string, version: string, kind: string, cover: File | undefined, actor: string) {
  if (kind !== 'paper' && kind !== 'answer') throw new Error('Choose a valid document type.');
  if (!cover || cover.size > 2 * 1024 * 1024) throw new Error('Choose a cover PDF no larger than 2 MiB.');
  const previous = await getCuratedResource(id, true);
  if (!previous || previous.updated_at !== version) throw new Error('This resource changed. Refresh before editing.');
  const key = kind === 'paper' ? previous.paper_key : previous.answer_key;
  if (!key) throw new Error('Choose a document with an existing PDF.');
  const input = await readPdf(cover);
  const bucket = getResourceR2Bucket();
  const current = await bucket.get(key);
  if (!current) throw new Error('Choose a document with an existing PDF.');
  if (current.size > 12 * 1024 * 1024) {
    await current.body.cancel();
    throw new Error('Each PDF must be 12 MiB or smaller.');
  }
  const {replacePdfCover} = await import('./curated-cover');
  const bytes = await replacePdfCover(await new Response(current.body).arrayBuffer(), input.bytes);
  const updated = await readPdf(new File([new Uint8Array(bytes)], 'cover-edition.pdf'));
  const column = kind === 'paper' ? 'paper' : 'answer';
  await bucket.put(updated.key, updated.bytes, {httpMetadata: {contentType: 'application/pdf'}});
  try {
    const row = await db().prepare(`UPDATE curated_resources SET ${column}_key=?,${column}_hash=?,updated_by=?,updated_at=?
      WHERE id=? AND updated_at=? RETURNING id`)
      .bind(updated.key, updated.hash, actor, nextVersion(version), id, version).first();
    if (!row) throw new Error('This resource changed. Refresh before editing.');
  } catch (error) {
    await bucket.delete(updated.key).catch(() => {});
    throw error;
  }
}

export async function setCuratedState(id: string, version: string, state: string, actor: string) {
  if (!['draft','published','archived'].includes(state)) throw new Error('Invalid publication status.');
  const row = await db().prepare('UPDATE curated_resources SET state=?,updated_by=?,updated_at=? WHERE id=? AND updated_at=? RETURNING id')
    .bind(state,actor,nextVersion(version),id,version).first();
  if (!row) throw new Error('This resource changed. Refresh before publishing.');
}

export async function listCuratedRevisions() {
  return (await db().prepare(`SELECT resource_id,version,json_extract(snapshot,'$.state') AS state,
    json_extract(snapshot,'$.title') AS title,json_extract(snapshot,'$.answer_key') IS NOT NULL AS has_answer
    FROM curated_resource_history ORDER BY version DESC LIMIT 500`).all<CuratedRevision>()).results ?? [];
}

export async function getCuratedRevisionFile(id: string, version: string, kind: 'paper' | 'answer') {
  const row = await db().prepare("SELECT json_extract(snapshot,?1) AS key FROM curated_resource_history WHERE resource_id=?2 AND version=?3")
    .bind(kind === 'answer' ? '$.answer_key' : '$.paper_key', id, version).first<{key: string | null}>();
  return row?.key ?? null;
}

export async function listArchiveCoverage() {
  return (await db().prepare('SELECT level,subject,year,session,category,scheme,kind,status FROM curated_archive_coverage ORDER BY year DESC,session,subject').all<ArchiveCoverage>()).results ?? [];
}

export async function saveArchiveCoverage(input: ResourceMetadata, actor: string) {
  const [level,subject,,,year,session,category,scheme] = metadata({...input,title:'Archive coverage'});
  const kind = input.kind;
  const status = input.status;
  if (kind !== 'paper' && kind !== 'answer') throw new Error('Choose a valid document type.');
  if (typeof status !== 'string' || !Object.hasOwn(coverageStatuses,status)) throw new Error('Choose a valid coverage status.');
  await db().prepare(`INSERT INTO curated_archive_coverage
    (level,subject,year,session,category,scheme,kind,status,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(level,subject,year,session,category,scheme,kind) DO UPDATE SET
    status=excluded.status,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
    .bind(level,subject,year,session,category,scheme,kind,status,actor,nextVersion()).run();
}

export async function getPublishedOfficialOriginal(id:string) {
  const result=await db().prepare(`SELECT d.official_url FROM cp_source_documents d
    JOIN curated_resources r ON r.id=d.curated_resource_id
    WHERE r.id=? AND r.state='published' AND d.document_kind='question-paper'
    AND d.rights_state IN ('link-only','authorized') AND d.official_url IS NOT NULL
    ORDER BY d.id LIMIT 2`).bind(id).all<{official_url:string}>();
  return result.results?.length===1?result.results[0].official_url:null;
}
