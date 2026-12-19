import "@/app/styles/notes-workspace.css";
import {redirect} from 'next/navigation';
import {notesWorkspaceHref,hasLinkedNoteContext} from '@/lib/notes/default-editor';
import {LoginRequired} from '@/components/auth/login-required';
import {NoteEditor} from '@/components/resources/note-editor';
import Link from 'next/link';
import {getNoteDetailModel,getResourceLibraryModel} from '@/lib/resources/service';
export const dynamic='force-dynamic';
export const metadata={title:'Create note | CA Progress'};
export default async function NewNotePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams;
 if(!hasLinkedNoteContext(params))redirect(notesWorkspaceHref(params));
 const model=await getResourceLibraryModel({includeOfficial:false,metadataOnly:true});
 if(model.mode==='setup')redirect('/onboarding?next=/notes/new');
 if(model.mode!=='ready')return <LoginRequired next="/notes/new" title="Sign in to create a note"/>;
 if(typeof params.draft==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.draft)){
  const existing=await getNoteDetailModel(params.draft);
  if(existing.mode==='ready'&&existing.canManage)redirect(`/notes/${params.draft}`);
 }
 const subject=typeof params.subjectId==='string'?model.subjects.find(item=>item.id===params.subjectId):undefined;
 const chapter=typeof params.chapterId==='string'?subject?.chapters.find(item=>item.id===params.chapterId):undefined;
 return <div className="note-authoring-entry"><Link href="/practice/notes">My Practice Notes</Link><NoteEditor subjects={model.subjects} availableUploads={model.myUploads} initialSubjectId={subject?.id} initialChapterId={chapter?.id}/></div>;
}
