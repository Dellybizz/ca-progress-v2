// Run on a trusted FFmpeg-capable Linux host, not inside the Cloudflare Worker.
import {createWriteStream} from 'node:fs';
import {mkdtemp,readdir,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {packageVideo} from './package-video-hls.mjs';

const [id,revision,scope]=process.argv.slice(2);
const fileMode=scope==='--file';
if(scope!==undefined&&!fileMode)throw Error('Invalid processing scope');
if(!/^[a-f0-9-]{36}$/.test(id||'')||!/^[a-f0-9]{64}$/.test(revision||''))throw Error('Usage: node scripts/resources/publish-video-hls.mjs RESOURCE_UUID SOURCE_SHA256 [--file]');
const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token,VIDEO_D1_DATABASE_ID:database,VIDEO_R2_BUCKET:bucket}=process.env;
if(!account||!token||!database||!bucket)throw Error('Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, VIDEO_D1_DATABASE_ID, VIDEO_R2_BUCKET');
const root='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account);
async function request(path,options={}){
 const response=await fetch(root+path,{...options,headers:{Authorization:'Bearer '+token,...options.headers}});
 if(!response.ok)throw Error('Cloudflare request failed: '+response.status);
 return response;
}
async function eligible(){
 const publicationJoin=fileMode?'':" JOIN published_videos p ON p.upload_id=u.id AND p.source_hash=i.content_sha256 AND p.source_key=i.source_key";
 const visibility=fileMode?"(u.visibility='private' OR (u.visibility='shared' AND u.moderation_status='approved'))":"p.state='published' AND u.visibility='shared' AND u.moderation_status='approved'";
 const sql=`SELECT i.source_key,u.size_bytes FROM uploaded_resources u JOIN resource_inspections i ON i.resource_id=u.id AND i.owner_user_id=u.owner_user_id AND i.source_key=u.storage_path${publicationJoin} WHERE u.id=? AND i.content_sha256=? AND ${visibility} AND i.state='ready' AND u.mime_type IN ('video/mp4','video/webm') AND u.storage_bucket=? AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w WHERE w.entity_kind='upload' AND w.entity_id=u.id AND w.trashed_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM storage_cleanup_deletions d WHERE d.file_kind='resource' AND d.file_id=u.id AND d.state IN ('deleting','deleted','review'))`;
 const response=await request('/d1/database/'+encodeURIComponent(database)+'/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params:[id,revision,'r2:'+bucket]})});
 const body=await response.json(),row=body.result?.[0]?.results?.[0];
 if(!body.success||!row||row.size_bytes<=0||row.size_bytes>1024**3)throw Error('Eligible verified video revision not found or exceeds 1 GiB processing limit');
 return row;
}
const object=key=>'/r2/buckets/'+encodeURIComponent(bucket)+'/objects/'+encodeURIComponent(key);
async function put(key,file,type){
 const body=await readFile(file);
 const response=await request(object(key),{method:'PUT',headers:{'Content-Type':type},body});
 const result=await response.json();
 if(!result.success)throw Error('R2 upload failed');
}
async function files(dir,prefix=''){
 const result=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const name=prefix+entry.name;
  if(entry.isDirectory())result.push(...await files(join(dir,entry.name),name+'/'));
  else result.push(name);
 }
 return result;
}
const tmp=await mkdtemp(join(tmpdir(),'cp-hls-'));
try{
 const row=await eligible(),source=join(tmp,'source'),output=join(tmp,'out');
 const response=await request(object(row.source_key));
 await pipeline(Readable.fromWeb(response.body),createWriteStream(source));
 if((await stat(source)).size!==row.size_bytes)throw Error('Source size mismatch');
 const descriptor=await packageVideo(source,revision,output),prefix='video-hls/'+id+'/'+revision+'/';
 const paths=await files(join(output,descriptor.generation),descriptor.generation+'/');
 for(let i=0;i<paths.length;i+=4)await Promise.all(paths.slice(i,i+4).map(path=>put(prefix+path,join(output,path),path.endsWith('.m3u8')?'application/vnd.apple.mpegurl':path.endsWith('.jpg')?'image/jpeg':'video/mp2t')));
 const current=await eligible();
 if(process.env.VIDEO_JOB_LEASE){
  const sql="SELECT 1 FROM video_transcode_jobs WHERE resource_id=? AND source_hash=? AND lease_id=? AND state='processing' AND lease_until>unixepoch()";
  const response=await request('/d1/database/'+encodeURIComponent(database)+'/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params:[id,revision,process.env.VIDEO_JOB_LEASE]})});
  const body=await response.json();if(!body.success||!body.result?.[0]?.results?.length)throw Error('Processing lease expired');
 }
 if(current.source_key!==row.source_key||current.size_bytes!==row.size_bytes)throw Error('Video eligibility changed during processing');
 // The readiness pointer is committed last; incomplete jobs cannot be played.
 await put(prefix+'ready.json',join(output,'ready.json'),'application/json');
 console.log(JSON.stringify({id,revision,descriptor}));
}finally{await rm(tmp,{recursive:true,force:true});}
