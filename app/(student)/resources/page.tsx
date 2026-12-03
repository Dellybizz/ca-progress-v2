import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {getStudentContext} from '@/lib/academic/student-context';
import {academicCatalogue} from '@/lib/resources/academic-catalogue';
import {AcademicCatalogue} from '@/components/resources/academic-catalogue';
import {AcademicWeightage} from '@/components/resources/academic-weightage';

export const dynamic = 'force-dynamic';
export const metadata:Metadata={title:'Resources | CA Progress'};
type Params=Record<string,string|string[]|undefined>;

export default async function ResourcesPage({searchParams}:{searchParams:Promise<Params>}){
 const params=await searchParams;
 if(typeof params.communityMessageId==='string'){
  const next=new URLSearchParams();
  for(const [key,value] of Object.entries(params))if(typeof value==='string')next.set(key,value);
  redirect('/notes?'+next);
 }
 const context=await getStudentContext();
 const level=typeof params.level==='string'?params.level:context.selection?.level;
 if(params.view==='weightage')return <AcademicWeightage level={level} subject={typeof params.subject==='string'?params.subject:undefined}/>;
 const materials=await academicCatalogue().catch(error=>{
  console.error('Academic catalogue unavailable',{type:error instanceof Error?error.name:'unknown'});
  return null;
 });
 return <AcademicCatalogue materials={materials??[]} params={params} defaultLevel={level} unavailable={!materials}/>;
}
