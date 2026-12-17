import { assetUrl } from '@/lib/assets/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { StorageCleanupWarning } from '@/components/billing/storage-cleanup-warning';
import { LoginRequired } from '@/components/auth/login-required';
import { ResourceCollections } from '@/components/resources/resource-collections';
import {ResourceViewport} from '@/components/resources/resource-viewport';
import { ResourceHubTabs } from '@/components/resources/resource-hub-tabs';
import { OfflineSnapshot } from '@/components/offline/offline-snapshot';
import { getResourceLibraryModel } from '@/lib/resources/service';
import { getStudentContext } from '@/lib/academic/student-context';
import { CuratedLibrary } from '@/components/resources/curated-library';
import { studyFilesDestination, resourceTab } from '@/lib/resources/navigation';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title:'My Study Files | CA Progress'};
const param = (value:string|string[]|undefined) => typeof value === 'string' ? value : undefined;

export default async function MyStudyFilesPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params = await searchParams;
  if(param(params.communityMessageId)){const next=new URLSearchParams();for(const [key,value] of Object.entries(params))if(typeof value==='string')next.set(key,value);redirect(`/notes?${next}`);}
  const tab = resourceTab(param(params.tab));
  const [context,model]=await Promise.all([getStudentContext(),getResourceLibraryModel({includeOfficial:false,metadataOnly:true})]);
  if(model.mode==='setup'&&tab!=='icai')redirect('/onboarding?next='+encodeURIComponent(studyFilesDestination(params,tab)));
  const selection=context.mode==='ready'?context.selection:null;
  const requestedSubject=param(params.subject)??param(params.subjectId);
  const content=model.mode==='ready'?<>
    <OfflineSnapshot kind="resources" data={model}/><StorageCleanupWarning/>
    <ResourceCollections model={model} initialLevel={param(params.level) ?? selection?.level} initialTab={tab} initialAcademicContext={{subjectId:param(params.subjectId),chapterId:param(params.chapterId)}} initialOfficialContext={{subject:requestedSubject,type:param(params.type)}}/>
  </>:tab==='icai'?<CuratedLibrary initialLevel={param(params.level) ?? selection?.level} initialCategory={param(params.type)}/>:<div className="resource-hub-guest"><LoginRequired next={studyFilesDestination(params,tab)} title="Sign in to open My Study Files"/><p>Published study material is available without signing in. <Link href={'/resources'}>Browse Resource Library →</Link></p></div>;
  return <div className="resource-hub resource-workspace" style={{fontFamily:'"My Files Inter", var(--font-sans)'}}>
    <style>{`@font-face{font-family:"My Files Inter";src:url("${assetUrl('font.filesInter')}") format("woff2");font-style:normal;font-weight:100 900;font-display:swap}`}</style>
    <ResourceViewport/><aside className="resource-workspace-sidebar"><div className="fm-sidebar-title"><span>My Study Files</span></div><ResourceHubTabs tab={tab} params={params}/><div id="fm-view-navigation"/><Link href="/updates" className="fm-updates-link">ICAI updates ↗</Link></aside><div className="resource-workspace-content">{content}</div><div id="fm-utility-dock" className="fm-utility-dock"/></div>;
}
