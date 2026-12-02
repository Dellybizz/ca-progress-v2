import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerAppRole} from '@/lib/authorization/server';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {getPublishedOfficialOriginal,getCuratedResource} from '@/lib/resources/curated-service';
import {PdfPreview} from '@/components/resources/pdf-preview';

import {vettedOriginalPdf} from '@/lib/resources/official-original.mjs';

export const dynamic = 'force-dynamic';
export default async function CuratedResourcePreview({params,searchParams}: {
  params: Promise<{id: string}>;
  searchParams: Promise<{draft?: string; kind?: string; page?: string}>;
}) {
  const {id} = await params;
  const {draft,kind,page} = await searchParams;
  const preview = draft === '1';
  if (preview && !hasAdminCapability(await getServerAppRole(),'resources.configure')) notFound();
  const entry = await getCuratedResource(id,preview);
  if (!entry || (kind === 'answer' && !entry.has_answer)) notFound();
  const source = `/api/curated-resources/${entry.id}/${kind === 'answer' ? 'answer' : 'paper'}${preview ? '?draft=1' : ''}`;
  const hasOriginal=!preview&&kind!=='answer'&&Boolean(vettedOriginalPdf(await getPublishedOfficialOriginal(id)));
  return <PdfPreview resourceAi={preview ? undefined : {id:entry.id,kind:kind==='answer'?'answer':'paper'}} initialPage={Math.max(1,Math.min(300,Math.floor(Number(page)||1)))} source={source} title={entry.title} close={<Link href={preview ? '/admin/resources/library' : '/resources?tab=icai'}>Close reader</Link>}
    actions={hasOriginal?<a href={`/api/curated-resources/${entry.id}/original`}>View Original PDF</a>:<a href={source}>Open this PDF</a>}/>;
}
