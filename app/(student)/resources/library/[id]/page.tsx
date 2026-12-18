import {academicAnswerAccess,academicDocument,protectedDocument} from '@/lib/resources/academic-catalogue';
import {safeSource} from '@/lib/resources/material-rows';
import Link from 'next/link';
import {Icon} from '@/components/ui/icon';
import {notFound} from 'next/navigation';
import {getServerAppRole} from '@/lib/authorization/server';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {getPublishedOfficialOriginal,getCuratedResource} from '@/lib/resources/curated-service';
import {FullscreenPdfPreview} from '@/components/resources/pdf-preview';

import {vettedOriginalPdf} from '@/lib/resources/official-original.mjs';

export const dynamic = 'force-dynamic';
export default async function CuratedResourcePreview({params,searchParams}: {
  params: Promise<{id: string}>;
  searchParams: Promise<{draft?: string; kind?: string; page?: string; repository?:string}>;
}) {
  const {id} = await params;
  const {draft,kind,page,repository} = await searchParams;
  if(repository==='1'){
    const doc=await academicDocument(id);
    if(!doc||(protectedDocument(doc.kind)&&!await academicAnswerAccess()))notFound();
    const source=`/api/curated-resources/${encodeURIComponent(doc.id)}/paper?repository=1`;
    const original=safeSource(doc.official);
    if(doc.rights==='link-only')return <main className="phase7-page">
      <Link href="/resources">Back to resources</Link><p>This document is available from its original source.</p>
      {original&&<a href={source}>View original source</a>}
    </main>;
    return <FullscreenPdfPreview source={source} filename={doc.filename??undefined} title={doc.title}
      initialPage={Math.max(1,Math.min(300,Math.floor(Number(page)||1)))}
      close={<Link href="/resources" className="pdf-preview-close" aria-label="Close PDF" title="Close PDF"><Icon name="close" size={18}/></Link>} actions={original&&<a href={original} target="_blank" rel="noreferrer">View Original PDF</a>}/>;
  }
  const preview = draft === '1';
  if (preview && !hasAdminCapability(await getServerAppRole(),'resources.configure')) notFound();
  if(kind==='answer'&&!preview&&!await academicAnswerAccess())notFound();
  const entry = await getCuratedResource(id,preview);
  if (!entry || (kind === 'answer' && !entry.has_answer)) notFound();
  const source = `/api/curated-resources/${entry.id}/${kind === 'answer' ? 'answer' : 'paper'}${preview ? '?draft=1' : ''}`;
  const hasOriginal=!preview&&kind!=='answer'&&Boolean(vettedOriginalPdf(await getPublishedOfficialOriginal(id)));
  return <FullscreenPdfPreview canManage={preview} initialPage={Math.max(1,Math.min(300,Math.floor(Number(page)||1)))} source={source} title={entry.title} close={<Link href={preview ? '/admin/resources/library' : '/resources'} className="pdf-preview-close" aria-label="Close PDF" title="Close PDF"><Icon name="close" size={18}/></Link>}
    actions={<>{preview&&<a href={source}>Open this PDF</a>}
    {hasOriginal&&<a href={`/api/curated-resources/${entry.id}/original`}>View Original PDF</a>}</>}/>;
}
