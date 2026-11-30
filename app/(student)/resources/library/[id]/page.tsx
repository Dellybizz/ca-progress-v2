import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerAppRole} from '@/lib/authorization/server';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {getCuratedResource} from '@/lib/resources/curated-service';
import {PdfPreview} from '@/components/resources/pdf-preview';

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
  return <PdfPreview resourceAi={preview ? undefined : {id:entry.id,kind:kind==='answer'?'answer':'paper'}} initialPage={Math.max(1,Math.min(300,Math.floor(Number(page)||1)))} source={source} title={entry.title} close={<Link href={preview ? '/admin/resources/library' : '/resources?tab=icai'}>Close reader</Link>}
    actions={<a href={source}>Open original PDF</a>}/>;
}
