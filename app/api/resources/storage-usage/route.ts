import {NextResponse} from 'next/server';
import {getStudentContext} from '@/lib/academic/student-context';
import {getResourceStorageAccess} from '@/lib/billing/service';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(){
 const context=await getStudentContext();
 if(context.mode!=='ready'||!context.userId)return json({error:'Sign in and finish student setup.'},401);
 try{
  const access=await getResourceStorageAccess(context.userId);
  return json({usedBytes:access.usedBytes,limitBytes:access.limitBytes,allowed:access.allowed});
 }catch{return json({error:'Storage usage unavailable.'},503);}
}
