import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const ladder=[[144,150],[180,240],[240,400],[360,750],[480,1200],[720,2500],[1080,4500]];
const probe=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',file],{encoding:'utf8'}));
export async function sha256(file){const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');}
export async function packageVideo(input,revision,output){
 input=resolve(input);output=resolve(output);
 if(!/^[a-f0-9]{64}$/.test(revision)||await sha256(input)!==revision)throw Error('Source revision mismatch');
 const info=probe(input),video=info.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic),duration=Number(info.format.duration);
 if(!info.format.format_name?.split(',').some(name=>['mov','mp4','matroska','webm'].includes(name))||!video||!Number.isFinite(duration)||duration<=0||duration>12*3600||video.width>8192||video.height>8192)throw Error('Unsupported source');
 const hasAudio=info.streams.some(s=>s.codec_type==='audio');
 const rotated=video.side_data_list?.some(s=>Math.abs(Number(s.rotation))%180===90);
 const nativeHeight=rotated?video.width:video.height;
 const choices=ladder.filter(([h])=>h<=nativeHeight);
 if(!choices.length)throw Error('Source is below minimum streaming resolution');
 if(nativeHeight<1080&&nativeHeight>choices.at(-1)[0]&&nativeHeight%2===0)choices.push([nativeHeight,Math.ceil(choices.at(-1)[1]*1.3)]);
 await mkdir(output,{recursive:false});
 const generation=randomUUID(),directory=join(output,generation);
 await mkdir(directory);
 const renditions=[];
 for(const [height,kbps] of choices){
  const name='v'+height,folder=join(directory,name);await mkdir(folder);
  execFileSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-i',input,'-map','0:'+video.index,'-map','0:a:0?','-vf','scale=-2:'+height+',fps=30','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-b:v',kbps+'k','-maxrate',Math.ceil(kbps*1.3)+'k','-bufsize',kbps*2+'k','-g','120','-keyint_min','120','-sc_threshold','0','-force_key_frames','expr:gte(t,n_forced*4)','-c:a','aac','-b:a','96k','-ac','2','-hls_time','4','-hls_playlist_type','vod','-hls_flags','independent_segments','-hls_segment_filename',join(folder,'seg%05d.ts'),join(folder,'index.m3u8')],{stdio:'inherit'});
  const playlist=await readFile(join(folder,'index.m3u8'),'utf8');
  const parts=[...playlist.matchAll(/#EXTINF:([\d.]+),[^\r\n]*\r?\n(seg\d{5}\.ts)/g)];
  if(!parts.length||!playlist.includes('#EXT-X-ENDLIST'))throw Error('Incomplete rendition');
  const actual=probe(join(folder,parts[0][2])).streams.find(s=>s.codec_type==='video');
  const sizes=await Promise.all(parts.map(async p=>({bytes:(await stat(join(folder,p[2]))).size,time:Number(p[1])})));
  const total=sizes.reduce((sum,x)=>sum+x.bytes,0),seconds=sizes.reduce((sum,x)=>sum+x.time,0);
  const bandwidth=Math.ceil(Math.max(...sizes.map(x=>8*x.bytes/x.time))*1.1);
  if(actual.height!==height||Math.abs(seconds-duration)>2)throw Error('Rendition failed validation');
  renditions.push({height,width:actual.width,bandwidth,average:Math.ceil(total*8/seconds),segments:parts.length});
 }
 // All independent variations have the same time boundaries.
 const boundaries=await Promise.all(renditions.map(r=>readFile(join(directory,'v'+r.height,'index.m3u8'),'utf8').then(s=>[...s.matchAll(/#EXTINF:([\d.]+)/g)].map(m=>Number(m[1])))));
 if(boundaries.some(b=>b.length!==boundaries[0].length||b.some((n,i)=>Math.abs(n-boundaries[0][i])>0.05)))throw Error('Segment boundaries differ');
 const master=['#EXTM3U','#EXT-X-VERSION:3','#EXT-X-INDEPENDENT-SEGMENTS',...renditions.flatMap(r=>['#EXT-X-STREAM-INF:BANDWIDTH='+r.bandwidth+',AVERAGE-BANDWIDTH='+r.average+',RESOLUTION='+r.width+'x'+r.height+',FRAME-RATE=30.000','v'+r.height+'/index.m3u8'])].join('\n')+'\n';
 await writeFile(join(directory,'master.m3u8'),master);
 execFileSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file,pipe','-ss',String(Math.min(3,duration/2)),'-i',input,'-map','0:'+video.index,'-frames:v','1','-vf','scale=\'min(1280,iw)\':-2','-q:v','3',join(directory,'poster.jpg')],{stdio:'inherit'});
 const descriptor={version:1,revision,generation,duration,renditions,hasAudio};
 await writeFile(join(output,'ready.json'),JSON.stringify(descriptor));
 return descriptor;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [input,revision,output]=process.argv.slice(2);
 if(!input||!revision||!output)throw Error('Usage: node scripts/resources/package-video-hls.mjs INPUT SHA256 NEW_OUTPUT_DIRECTORY');
 console.log(JSON.stringify(await packageVideo(input,revision,output)));
}
