import "@/app/styles/notes-workspace.css";
import { Suspense } from "react";
import { optionalUser } from "@/lib/auth/server";
import { getHotD1Database } from "@/lib/data/d1/runtime";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LoginRequired } from "@/components/auth/login-required";
import {NoteReader} from "@/components/notes/note-reader";
import { NoteEditor } from "@/components/resources/note-editor";
import { NoteOwnerActions } from "@/components/resources/resource-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getNoteDetailModel } from "@/lib/resources/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Note | CA Progress" };

function SourceCard({ source }: { source: NonNullable<Extract<Awaited<ReturnType<typeof getNoteDetailModel>>, { mode: "ready" }>["note"]["source"]> }) {
  return <Card><CardHeader title="Saved from Community" description="Source attribution is retained with this revision note." action={<Badge tone="brand">Attributed</Badge>}/><CardBody><div className="phase7-document-meta"><span>Answer by {source.authorLabel ?? "Community member"}</span>{source.createdAt ? <span>{new Date(source.createdAt).toLocaleString()}</span> : null}</div>{source.question ? <div><strong>Original question</strong><p>{source.question}</p></div> : null}{source.answer ? <div><strong>Saved answer</strong><p>{source.answer}</p></div> : null}{source.discussionPath ? <Link className="ui-text-link" href={source.discussionPath}>Open original discussion →</Link> : null}</CardBody></Card>;
}

export default async function NoteDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params;
  const fromPractice = (await searchParams).from === "practice";
  const opening = await getOwnedOpening(id);
  return <Suspense fallback={<OpeningSpread opening={opening} />}>
    <NoteDetailContent id={id} fromPractice={fromPractice} />
  </Suspense>;
}

type Opening = { title: string; pages: string[]; excerpt: string };

async function getOwnedOpening(id: string): Promise<Opening | null> {
  const user = await optionalUser();
  if (!user) return null;
  const row = await getHotD1Database().prepare(`
    SELECT n.title, substr(n.body_text,1,800) AS excerpt,
      json_extract(m.document_json, '$.openingSpread') AS pages
    FROM notes n JOIN note_revision_metadata m ON m.note_id=n.id AND m.user_id=n.user_id
    WHERE n.id=?1 AND n.user_id=?2 AND n.visibility='private'
      AND json_extract(m.document_json, '$.format')='note-chunks-v1'
      AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w
        WHERE w.entity_kind='note' AND w.entity_id=n.id AND w.trashed_at IS NOT NULL)
  `).bind(id,user.id).first<{ title: string; pages: string | null; excerpt: string }>();
  if (!row) return null;
  const stored: unknown = row.pages ? JSON.parse(row.pages) : null;
  const pages = Array.isArray(stored) && stored.length <= 2 &&
    stored.every(value => typeof value === "string") &&
    new TextEncoder().encode(stored.join("")).length <= 64 * 1024 ? stored : [];
  return { title: row.title, pages, excerpt: row.excerpt };
}

function OpeningSpread({ opening }: { opening: Opening | null }) {
  if (!opening) return <div className="note-editor-placeholder" role="status" aria-label="Opening note editor"><span/></div>;
  return <section className="note-opening-preview" aria-label="Saved note preview" aria-busy="true">
    <header><h1>{opening.title}</h1><p role="status">Loading the editor…</p></header>
    <div className="note-opening-pages">
      {opening.pages.length
        ? opening.pages.map((html, index) => <article key={index}><NoteReader html={html}/></article>)
        : <article><p>{opening.excerpt}</p></article>}
    </div>
  </section>;
}

async function NoteDetailContent({ id, fromPractice }: { id: string; fromPractice: boolean }) {
  const model = await getNoteDetailModel(id);
  if (model.mode === "guest") return <div className="phase7-page"><LoginRequired next={`/notes/${id}`} title="Sign in to view this note"/></div>;
  if (model.mode === "missing") notFound();
  const { note } = model;
  if(model.canManage)return <div className="note-authoring-entry">
    {fromPractice&&<Link className="ui-text-link" href="/practice/notes">Back to My Practice Notes</Link>}
    <NoteEditor note={note} subjects={model.subjects} availableUploads={model.availableUploads}/>
  </div>;
  return <div className="phase7-page"><PageHeader preview={false} eyebrow="Community · Approved" title={note.title} description={`${note.ownerLabel} · ${note.subjectTitle ?? "General note"}`}/>{note.source ? <SourceCard source={note.source}/> : null}<Card className="phase7-community-detail"><CardHeader title="Shared note" description="This note was explicitly shared and passed CA Progress resource moderation." action={<Badge tone="success">Community · Approved</Badge>}/><CardBody><NoteReader html={note.bodyHtml}/><div className="phase7-document-meta">{note.chapterTitle ? <span>{note.chapterTitle}</span> : null}{note.topicTitle ? <span>{note.topicTitle}</span> : null}{note.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div><NoteOwnerActions id={note.id} canReport={model.canReport}/></CardBody></Card></div>;
}
