import {adminAuthorizationStatus,requireAdminCapability} from '@/lib/authorization/server';
import {publishQuestion,saveQuestion} from '@/lib/questions/service';
import {field} from '@/lib/questions/content';

export async function POST(request:Request) {
 if(request.headers.get('sec-fetch-site')==='cross-site'||request.headers.get('x-ca-question-editor')!=='1') return Response.json({error:'Invalid request.'},{status:403});
 try {
  const actor=await requireAdminCapability('resources.configure');
  if(Number(request.headers.get('content-length'))>280000) return Response.json({error:'Request exceeds the size limit.'},{status:413});
  const form=await request.formData();
  if(form.get('action')==='publish'){
   if(form.get('approved')!=='yes') throw Error('Confirm academic review before publishing.');
   const id=field(form.get('id'),'question ID',36),revision=Number(form.get('revision'));
   if(!Number.isSafeInteger(revision)||revision<1) throw Error('Check the revision.');
   await publishQuestion(id,revision,actor.user.id);
  }else if(form.get('action')==='draft') await saveQuestion(form,actor.user.id);
  else return Response.json({error:'Unknown action.'},{status:400});
  return Response.json({ok:true});
 }catch(error){
  const status=adminAuthorizationStatus(error), message=error instanceof Error?error.message:'';
  const validation=/^(Check |Expected |Choose |Use |Enter |Question content|Part labels|Alternatives|Each choice|A question|Refresh |This question|The draft|Confirm )/.test(message);
  if(!status&&!validation) console.error('Question bank write failed',error);
  return Response.json({error:status?'Access denied.':validation?message:'Unable to save the question.'},{status:status??(validation?400:500)});
 }
}
