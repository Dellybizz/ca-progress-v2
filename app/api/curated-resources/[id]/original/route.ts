import {getPublishedOfficialOriginal} from '@/lib/resources/curated-service';
import {vettedOriginalPdf} from '@/lib/resources/official-original.mjs';

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
 const {id}=await params;
 const source=vettedOriginalPdf(await getPublishedOfficialOriginal(id));
 const headers=new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});
 if(!source)return new Response('Original source unavailable.',{status:404,headers});
 headers.set('Location',source);
 return new Response(null,{status:302,headers});
}
