import { applyNoteDelta, type NoteDelta } from "@/lib/notes/document-delta";
import { getResourceR2Bucket } from "@/lib/resources/r2";
import { readNoteChunkPointer, restoreNoteDocument, stageNoteDocument } from "@/lib/notes/chunked-document";
import {hierarchyWriteNeedsReload,accountingWriteNeedsReload,workingNotesWriteNeedsReload,objectManipulationWriteNeedsReload} from '@/lib/notes/hierarchy-compatibility';
import {validateStructuredNote,renderStructuredNote,renderNoteOpeningSpread,type NoteNode,type StructuredNote} from "@/lib/notes/structured-document";
import { NextResponse } from "next/server";
import { getProfileForUser, optionalUser } from "@/lib/auth/server";
import { savePhase6Note } from "@/lib/notes/phase6";
import { cleanText, normalizeTags, nullableId, richTextToPlainText, sanitizeRichTextHtml } from "@/lib/resources/validation";
import { assertNoteContentSize } from '@/lib/notes/content-limits';
import { getD1RuntimeDatabase } from '@/lib/data/d1/client';
import { stageOfflineWrites } from '@/lib/offline/atomic';
import { offlineTransaction } from '@/lib/offline/transaction-context';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {getStudentContext} from '@/lib/academic/student-context';

import {noteStudyScope} from '@/lib/notes/study-scope';

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const identity = await optionalUser();
  if (!identity) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 }); }
  if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid note request.'},{status:400});

  if(body.expectedOwnerId!==undefined&&body.expectedOwnerId!==identity.id)return NextResponse.json({error:'Your account changed. Reopen this editor before saving.'},{status:409});
  if(typeof body.expectedContextKey==='string'&&noteStudyScope((await getStudentContext()).contextKey,identity.id)!==noteStudyScope(body.expectedContextKey,identity.id))return NextResponse.json({error:'Your study profile changed. Reopen this editor before saving.'},{status:409});
  let loadedBase: { stored: string; json: string } | undefined;
  if (body.documentDelta !== undefined) {
    if (body.document !== undefined || typeof body.id !== "string" || body.id.length > 160 ||
        typeof body.expectedRevision !== "number" || !Number.isSafeInteger(body.expectedRevision)) {
      return NextResponse.json({ error: "Invalid notebook update." }, { status: 400 });
    }
    const db = getHotD1Database();
    const base = await db.prepare(`
      SELECT m.document_json,n.title,n.body_html,n.subject_id,n.chapter_id,n.visibility,n.updated_at, (SELECT COALESCE(max(id),0) FROM resource_file_activity
        WHERE entity_kind='note' AND entity_id=m.note_id AND owner_user_id=m.user_id) AS revision
      FROM note_revision_metadata m JOIN notes n ON n.id=m.note_id AND n.user_id=m.user_id
      WHERE m.note_id=?1 AND m.user_id=?2 AND n.visibility='private'
    `).bind(body.id, identity.id).first<{ document_json: string; revision: number; title: string; body_html: string; subject_id: string|null; chapter_id: string|null; visibility: string; updated_at: string }>();
    if (!base) {
      return NextResponse.json({ error: "The saved private note could not be found for this update.", code: "NOTE_BASE_UNAVAILABLE" }, { status: 409 });
    }
    try {
      const pointer = readNoteChunkPointer(base.document_json);
      const original = pointer
        ? await restoreNoteDocument(getResourceR2Bucket(), identity.id, body.id, pointer)
        : base.document_json;
      const document = validateStructuredNote(JSON.parse(original),undefined,true);
      if ((body.documentDelta as NoteDelta | null)?.baseDocumentRevision !== document.revisionId) {
        return NextResponse.json({ error: "The editor content changed before upload. Your device draft is retained.", code: "NOTE_REVISION_CONFLICT" }, { status: 409 });
      }
      if (base.revision !== body.expectedRevision) {
        const expected = body.expectedNoteBaseline;
        const keys = ["title", "body_html", "subject_id", "chapter_id", "visibility", "updated_at"] as const;
        if (!expected || typeof expected !== "object" ||
            !keys.every(key => (expected as Record<string, unknown>)[key] === base[key])) {
          return NextResponse.json({ error: "The notebook record changed before upload. Your device draft is retained.", code: "NOTE_REVISION_CONFLICT" }, { status: 409 });
        }
        // Non-content file activity can advance the number. The final D1
        // transaction still compares against the precise revision read above.
        body.expectedRevision = base.revision;
      }
      body.document = applyNoteDelta(document, body.documentDelta as NoteDelta);
      loadedBase = { stored: base.document_json, json: original };
    } catch {
      return NextResponse.json({ error: "The changed blocks could not be combined with the cloud copy. Your device draft is retained.", code: "NOTE_DELTA_INVALID" }, { status: 400 });
    }
  }
  const title = cleanText(body.title, 160);
  const rawHtml = typeof body.bodyHtml === "string" ? body.bodyHtml : "";
  let bodyHtml: string, bodyText: string;let document:StructuredNote|undefined;
  const privateSnapshot = body.visibility === "private";
  try {
    if (body.document !== undefined) document = validateStructuredNote(body.document, undefined, privateSnapshot);
    let preview = false;
    if (document && privateSnapshot && new TextEncoder().encode(JSON.stringify(document)).length > 850_000) {
      preview = true;
      bodyHtml = privateNotePreview(document.content);
    } else if (document) {
      try {
        bodyHtml = renderStructuredNote(document);
      } catch (error) {
        if (!privateSnapshot || !(error instanceof Error) || !/Rendered note is too large|Note text is too large/.test(error.message)) throw error;
        preview = true;
        bodyHtml = privateNotePreview(document.content);
      }
    } else {
      bodyHtml = sanitizeRichTextHtml(rawHtml);
    }
    bodyText = richTextToPlainText(bodyHtml);
    if (document && privateSnapshot && !preview) {
      try {
        assertNoteContentSize(bodyHtml, bodyText);
      } catch (error) {
        if (!(error instanceof Error) || !/too large/i.test(error.message)) throw error;
        preview = true;
        bodyHtml = privateNotePreview(document.content);
        bodyText = richTextToPlainText(bodyHtml);
      }
    }
    assertNoteContentSize(bodyHtml, bodyText, Boolean(document) && !privateSnapshot);
    if (preview && !bodyText) throw new Error("Notebook preview could not be created.");
  }
  catch (error) { const message=error instanceof Error?error.message:'Invalid document.';const large=/too large/i.test(message);return NextResponse.json({error:message,code:large?'DOCUMENT_TOO_LARGE':'INVALID_DOCUMENT'},{status:large?413:400}); }
  let visibility: "private" | "shared" = body.visibility === "shared" ? "shared" : "private";
  const noteId = typeof body.id === "string" && body.id.trim() && body.id.length<=160 ? body.id : null;
  if(body.id!==undefined&&body.id!==null&&!noteId)return NextResponse.json({error:'Invalid note ID.'},{status:400});
  if(document&&document.entryId!==(noteId??body.clientId))return NextResponse.json({error:'Document identity does not match this note.'},{status:400});
  const createId = !noteId && typeof body.clientId === "string" && /^[0-9a-f-]{36}$/i.test(body.clientId) ? body.clientId : null;
  let subjectId = nullableId(body.subjectId);
  let chapterId = nullableId(body.chapterId);
  let topicId = nullableId(body.topicId);
  const sourceMessageId = nullableId(body.sourceMessageId);
  let resourceIds = Array.isArray(body.resourceIds) ? body.resourceIds.filter((value): value is string => typeof value === "string") : [];
  let tags = normalizeTags(body.tags);
  if(document){try{validateStructuredNote(document,resourceIds,privateSnapshot);}catch(error){return NextResponse.json({error:String(error instanceof Error?error.message:error)},{status:400});}}

  if (!title) return NextResponse.json({ error: "A note title is required." }, { status: 400 });
  if (!bodyText && !bodyHtml) return NextResponse.json({ error: "Add some note content before saving." }, { status: 400 });

  try {
    let previousSnapshot: Parameters<typeof stageNoteDocument>[4];
    if(noteId){
      const oldDocument=await getHotD1Database().prepare('SELECT document_json FROM note_revision_metadata WHERE note_id=?1 AND user_id=?2').bind(noteId,identity.id).first<{document_json:string}>();
      if(oldDocument?.document_json){const pointer = readNoteChunkPointer(oldDocument.document_json);
      const previousJson = loadedBase?.stored === oldDocument.document_json ? loadedBase.json
        : pointer ? await restoreNoteDocument(getResourceR2Bucket(), identity.id, noteId, pointer) : oldDocument.document_json;
      if (pointer) previousSnapshot = { pointer, json: previousJson };
      let previous;try{previous=JSON.parse(previousJson);}catch{}if(previous?.engine==='tiptap'&&(!document||previous.engineSchemaVersion!==1||previous.schemaVersion!==1))return NextResponse.json({error:'This note uses the new editor. Update or reload CA Progress before editing it.',code:'NOTE_EDITOR_REQUIRED'},{status:409});if(hierarchyWriteNeedsReload(previous,body.editorCapabilities)||accountingWriteNeedsReload(previous,body.editorCapabilities)||workingNotesWriteNeedsReload(previous,body.editorCapabilities)||objectManipulationWriteNeedsReload(previous,body.editorCapabilities))return NextResponse.json({error:'This note uses newer editing controls. Reload CA Progress before saving. Your saved note is unchanged.',code:'NOTE_EDITOR_REQUIRED'},{status:409});if(document&&previous?.legacyHtml)document={...document,legacyHtml:previous.legacyHtml};else if(document&&previous?.format==='html')document={...document,legacyHtml:previous.html};}
    }
    if(noteId){
      const db=getHotD1Database();
      const existing=await db.prepare('SELECT n.visibility,n.subject_id,n.chapter_id,m.topic_id FROM notes n LEFT JOIN note_revision_metadata m ON m.note_id=n.id AND m.user_id=n.user_id WHERE n.id=?1 AND n.user_id=?2').bind(noteId,identity.id).first<{visibility:string;subject_id:string|null;chapter_id:string|null;topic_id:string|null}>();
      if(existing){
        if(body.visibility===undefined)visibility=existing.visibility==='shared'?'shared':'private';
        if(body.subjectId===undefined)subjectId=existing.subject_id;
        if(body.chapterId===undefined)chapterId=existing.chapter_id;
        if(body.topicId===undefined)topicId=existing.topic_id;
        if(body.tags===undefined){const rows=await db.prepare('SELECT t.name FROM note_tags t JOIN note_tag_map m ON m.tag_id=t.id WHERE m.note_id=?1').bind(noteId).all<{name:string}>();tags=(rows.results??[]).map(row=>row.name);}
        if(body.resourceIds===undefined){const rows=await db.prepare('SELECT resource_id FROM note_resource_links WHERE note_id=?1 AND user_id=?2').bind(noteId,identity.id).all<{resource_id:string}>();resourceIds=(rows.results??[]).map(row=>row.resource_id);}
      }
    }
    const requestHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({title,bodyHtml,document,subjectId,chapterId,topicId,tags,visibility,sourceMessageId,resourceIds})))),byte=>byte.toString(16).padStart(2,'0')).join('');
    if(createId){
      const existing=await getHotD1Database().prepare("SELECT n.id,n.moderation_status,n.visibility,r.request_hash FROM notes n LEFT JOIN note_create_receipts r ON r.note_id=n.id AND r.owner_user_id=n.user_id WHERE n.id=?1 AND n.user_id=?2 AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w WHERE w.entity_kind='note' AND w.entity_id=n.id AND w.trashed_at IS NOT NULL)").bind(createId,identity.id).first<{id:string;moderation_status:string;visibility:string;request_hash:string|null}>();
      if(existing){const revision=await getHotD1Database().prepare("SELECT COALESCE(max(id),0) revision FROM resource_file_activity WHERE entity_kind='note' AND entity_id=?1 AND owner_user_id=?2").bind(existing.id,identity.id).first<{revision:number}>();if(existing.request_hash!==requestHash)return NextResponse.json({id:existing.id,noteRevision:revision?.revision??0,error:'An earlier version is already saved. Your latest edits remain here; save again to update that note.'},{status:409});return NextResponse.json({id:existing.id,noteRevision:revision?.revision??0,status:existing.moderation_status,visibility:existing.visibility},{status:200});}
    }
    const documentId = noteId ?? createId;
    let documentJson = document ? JSON.stringify(document) : undefined;
    if (documentJson && privateSnapshot && !documentId && new TextEncoder().encode(documentJson).length > 850_000) {
      return NextResponse.json({ error: "This notebook needs a stable note ID before its chunks can be saved.", code: "NOTE_STORAGE_ID_REQUIRED" }, { status: 400 });
    }
    if (document && documentJson && documentId && visibility === "private" && new TextEncoder().encode(documentJson).length > 256 * 1024) {
      try {
        documentJson = await stageNoteDocument(getResourceR2Bucket(), identity.id, documentId, documentJson, previousSnapshot, renderNoteOpeningSpread(document));
      } catch {
        return NextResponse.json({ error: "Cloud storage did not finish uploading the notebook chunks. Your saved revision is unchanged.", code: "NOTE_CHUNK_UPLOAD_FAILED" }, { status: 503 });
      }
    }
    const profile = await getProfileForUser(identity.id);
    const save = async () => {const result=await savePhase6Note({
      id: noteId,
      createId,
      documentJson,
      userId: identity.id,
      ownerLabel: profile?.display_name?.trim() || "CA Progress student",
      title,
      bodyHtml,
      bodyText,
      subjectId,
      chapterId,
      topicId,
      tags,
      visibility,
      sourceMessageId,
      resourceIds,
    });
      if(createId)await getHotD1Database().prepare('INSERT INTO note_create_receipts(note_id,owner_user_id,request_hash) VALUES(?1,?2,?3)').bind(result.id,identity.id,requestHash).run();
      return result;
    };
    // An offline replay already has a larger receipt/guard transaction. Online
    // saves stage note, tags, attribution and linked files in one atomic batch.
    const outer = offlineTransaction.getStore();
    let result: Awaited<ReturnType<typeof save>>;
    if (outer) result = await save();
    else {
      const real = getD1RuntimeDatabase(); const staged = stageOfflineWrites(real);
      result = await offlineTransaction.run({db:staged.db,afterCommit:[]}, save);
      if(noteId&&typeof body.expectedRevision==='number'){
        const guardId=crypto.randomUUID();
        const guard=real.prepare("INSERT INTO resource_save_guards(id,ok) VALUES(?1,CASE WHEN (SELECT COALESCE(max(id),0) FROM resource_file_activity WHERE entity_kind='note' AND entity_id=?2 AND owner_user_id=?3)=?4 THEN 1 ELSE 0 END)").bind(guardId,noteId,identity.id,body.expectedRevision);
        await real.batch([guard,...staged.writes,real.prepare('DELETE FROM resource_save_guards WHERE id=?1').bind(guardId)]);
      }else await real.batch(staged.writes);
    }
    const revisionRow=await getHotD1Database().prepare("SELECT COALESCE(max(id),0) revision FROM resource_file_activity WHERE entity_kind='note' AND entity_id=?1 AND owner_user_id=?2").bind(result.id,identity.id).first<{revision:number}>();
    const offlineBaseline = privateSnapshot
      ? await getHotD1Database().prepare("SELECT title,body_html,subject_id,chapter_id,visibility,updated_at FROM notes WHERE id=?1 AND user_id=?2")
        .bind(result.id, identity.id).first<Record<string, unknown>>()
      : null;
    return NextResponse.json({ id: result.id, status: result.status, visibility: result.visibility,noteRevision:revisionRow?.revision??0,
      ...(offlineBaseline ? { _offlineBaseline: offlineBaseline } : {}) }, { status: noteId ? 200 : 201 });
  } catch (error) {
    if(/resource_save_guards|CHECK constraint failed: ok\s*=\s*1/i.test(String(error)))return NextResponse.json({error:'The cloud revision changed during the final commit. Your device draft is retained.',code:'NOTE_REVISION_CONFLICT'},{status:409});
    return NextResponse.json({ error: error instanceof Error ? error.message : "Note could not be saved." }, { status: 400 });
  }
}

function privateNotePreview(root: NoteNode) {
  let text = "";
  function visit(node: NoteNode) {
    if (text.length >= 8_000) return;
    if (node.type === "text") text += (node.text ?? "").slice(0, 8_000 - text.length) + " ";
    for (const child of node.content ?? []) {
      if (text.length >= 8_000) break;
      visit(child);
    }
  }
  visit(root);
  const excerpt = text.trim().replace(/[&<>]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character] ?? character);
  return "<p>Open the notebook to view the complete content.</p>" + (excerpt ? `<p>${excerpt}</p>` : "");
}
