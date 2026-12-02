import { practiceAttachmentVisible } from "./service.mjs";

export async function readWorkspace(db,owner,view) {
  if (!owner) throw new Error("Owned Practice workspace required");
  const all=async(sql,...params)=>(await db.prepare(sql).bind(...params).all()).results??[];
  if (view==="history") return {sessions:await all(`SELECT s.id,s.state,s.created_at AS created,
    coalesce(q.chapter,'Practice session') AS chapter,q.subject,
    count(*) AS total,
    sum(CASE WHEN p.self_reported=1 OR EXISTS(SELECT 1 FROM cp_question_attempts a WHERE a.item_id=i.id AND a.user_id=i.user_id
      AND a.kind='response') THEN 1 ELSE 0 END) AS completed
    FROM cp_practice_sessions s JOIN cp_practice_session_requests r ON (r.session_id,r.user_id)=(s.id,s.user_id)
    JOIN cp_practice_session_items i ON (i.session_id,i.user_id)=(s.id,s.user_id)
    JOIN cp_practice_session_items head ON (head.session_id,head.user_id,head.ordinal)=(s.id,s.user_id,1)
    LEFT JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(head.question_id,head.question_revision)
    LEFT JOIN cp_practice_player_items p ON (p.item_id,p.user_id)=(i.id,i.user_id)
    WHERE s.user_id=? AND s.state IN ('active','paused','completed')
    GROUP BY s.id ORDER BY s.created_at DESC,r.rowid DESC`,owner),notes:[]};

  const notes=await all(`WITH files AS (
    SELECT a.item_id,count(*) AS attachments FROM cp_practice_player_attachments a
    JOIN uploaded_resources u ON u.id=a.resource_id AND u.owner_user_id=a.user_id
    WHERE a.user_id=?1 AND ${practiceAttachmentVisible} GROUP BY a.item_id
  ), written AS (
    SELECT n.id AS noteId,n.title,substr(n.body_text,1,240) AS excerpt,n.updated_at AS updated,
      q.subject,q.chapter,q.marks_half AS marksHalf,l.question_id AS questionId,q.revision,
      i.session_id AS sessionId,i.ordinal,coalesce(f.attachments,0) AS attachments
    FROM cp_question_note_links l JOIN notes n ON (n.id,n.user_id)=(l.note_id,l.user_id)
    LEFT JOIN cp_practice_player_items p ON p.item_id=(SELECT p2.item_id FROM cp_practice_player_items p2
      JOIN cp_practice_session_items i2 ON (i2.id,i2.user_id)=(p2.item_id,p2.user_id) AND i2.question_id=l.question_id
      WHERE p2.note_id=n.id AND p2.user_id=n.user_id ORDER BY p2.rowid DESC LIMIT 1)
    LEFT JOIN cp_practice_session_items i ON (i.id,i.user_id)=(p.item_id,p.user_id)
    LEFT JOIN cp_public_question_headers q ON q.question_id=l.question_id AND q.revision=coalesce(i.question_revision,
      (SELECT max(h.revision) FROM cp_public_question_headers h WHERE h.question_id=l.question_id))
    LEFT JOIN files f ON f.item_id=i.id
    WHERE l.user_id=?1 AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w
      WHERE w.owner_user_id=n.user_id AND w.entity_kind='note' AND w.entity_id=n.id AND w.trashed_at IS NOT NULL)
    UNION ALL
    SELECT NULL,coalesce(q.title,'Handwritten work'),NULL,s.created_at,q.subject,q.chapter,q.marks_half,i.question_id,q.revision,
      i.session_id,i.ordinal,f.attachments FROM files f JOIN cp_practice_session_items i ON i.id=f.item_id
      JOIN cp_practice_sessions s ON (s.id,s.user_id)=(i.session_id,i.user_id)
      LEFT JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(i.question_id,i.question_revision)
      WHERE i.user_id=?1 AND NOT EXISTS(SELECT 1 FROM cp_practice_player_items p
        JOIN cp_question_note_links l ON (l.note_id,l.user_id,l.question_id)=(p.note_id,p.user_id,i.question_id)
        JOIN notes n ON (n.id,n.user_id)=(l.note_id,l.user_id)
        WHERE p.item_id=i.id AND p.user_id=i.user_id AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w
          WHERE w.owner_user_id=n.user_id AND w.entity_kind='note' AND w.entity_id=n.id AND w.trashed_at IS NOT NULL))
  ) SELECT w.*,EXISTS(SELECT 1 FROM cp_question_bookmarks b WHERE b.user_id=?1 AND b.question_id=w.questionId) AS bookmarked
    FROM written w ORDER BY updated DESC,questionId,noteId`,owner);
  return {sessions:[],notes};
}
