import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {cookies} from 'next/headers';
import {PageHeader} from '@/components/ui/page-header';
import {SharePublicLibrary} from '@/components/resources/share-public-library';
import {PUBLIC_RESOURCES_PATH,PUBLIC_SITE_ORIGIN,isPublicResourcesQuery} from '@/config/public-site';
import {studyFilesDestination,resourceTab} from '@/lib/resources/navigation';
import {getStudentContext} from '@/lib/academic/student-context';
import {academicCatalogue} from '@/lib/resources/academic-catalogue';
import {AcademicCatalogue} from '@/components/resources/academic-catalogue';
import {ResourcesPreview} from '../resources-preview/resources-preview';
import {AcademicWeightage} from '@/components/resources/academic-weightage';

export const dynamic = 'force-dynamic';
type Params=Record<string,string|string[]|undefined>;
const title = "CA Exam Papers, Suggested Answers, RTPs & MTPs";
const description = "Browse ICAI past exam papers, available suggested answers, revision test papers and mock test papers for CA Foundation, Intermediate and Final. Filter by subject and attempt.";

export async function generateMetadata({searchParams}:{searchParams:Promise<Params>}):Promise<Metadata>{
 const [params,sessionCookies]=await Promise.all([searchParams,cookies()]);
 if(sessionCookies.has("ca_session")||!isPublicResourcesQuery(Object.keys(params))){
  return {title:"Resources",robots:{index:false,follow:false}};
 }
 const url=PUBLIC_SITE_ORIGIN+PUBLIC_RESOURCES_PATH;
 return {
  title,description,alternates:{canonical:url},robots:{index:true,follow:true},
  openGraph:{type:"website",siteName:"CA Progress",title,description,url},
  twitter:{card:"summary",title,description},
 };
}

export default async function ResourcesPage({searchParams}:{searchParams:Promise<Params>}){
 const params=await searchParams;
 if(typeof params.communityMessageId==='string'){
  const next=new URLSearchParams();
  for(const [key,value] of Object.entries(params))if(typeof value==='string')next.set(key,value);
  redirect('/notes?'+next);
 }
 if(params.tab==='my'||params.tab==='shared'||params.fmView!==undefined||params.fmFolder!==undefined||params.chapterId!==undefined||params.subjectId!==undefined){
  redirect(studyFilesDestination(params,resourceTab(params.tab)));
 }
 const context=await getStudentContext();
 const level=typeof params.level==='string'?params.level:context.selection?.level;
 if(params.view==='weightage')return <AcademicWeightage level={level} params={params}/>;
 const materials=await academicCatalogue().catch(error=>{
  console.error('Academic catalogue unavailable',{type:error instanceof Error?error.name:'unknown'});
  return null;
 });
 // Preserve existing advanced links and the old catalogue as an explicit fallback.
 if(params.view==='classic'||params.series!==undefined||params.chapter!==undefined||params.topic!==undefined||params.sort!==undefined){
  return <AcademicCatalogue materials={materials??[]} params={params} defaultLevel={level} unavailable={!materials}/>;
 }
 const publicLanding=!context.userId&&isPublicResourcesQuery(Object.keys(params));
 return <>
  {publicLanding&&<PageHeader eyebrow="CA Progress Resources" title="ICAI CA exam papers and suggested answers"
   description={description} actions={<SharePublicLibrary/>}/>}
  <ResourcesPreview key={context.contextKey+JSON.stringify(params)} materials={materials} initialLevel={context.selection?.level??'intermediate'}
   initialParams={params} sessionScope={context.userId?context.contextKey:undefined} route={PUBLIC_RESOURCES_PATH}/>
 </>;
}

