export type LessonChapter={start:number;title:string};
export type CaptionCue={start:number;end:number;text:string};
export type LessonTrack={language:string;label:string;cues:CaptionCue[]};
export type VideoLesson={sequence:number|null;chapters:LessonChapter[];tracks:LessonTrack[]};
export const EMPTY_VIDEO_LESSON:VideoLesson={sequence:null,chapters:[],tracks:[]};
const MAX_SECONDS=604800;
export function parseLessonTime(value:string):number{
 const parts=value.trim().split(':');
 if(parts.length<2||parts.length>3||!parts.every((p,i)=>i===parts.length-1?/^\d{1,2}(?:\.\d{1,3})?$/.test(p):/^\d{1,3}$/.test(p)))throw Error('Use MM:SS or HH:MM:SS timestamps.');
 const nums=parts.map(Number);if(nums.at(-1)! >=60||parts.length===3&&nums[1]>=60)throw Error('Invalid timestamp.');
 const seconds=nums.reduce((n,p)=>n*60+p,0);if(seconds>MAX_SECONDS)throw Error('Timestamp is too large.');return seconds;
}
export function parseLessonChapters(value:unknown):LessonChapter[]{
 if(typeof value!=='string'||value.length>16000)throw Error('Chapter text is too large.');
 const lines=value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(lines.length>100)throw Error('Use up to 100 chapters.');
 const chapters=lines.map(line=>{const match=line.match(/^(\S+)\s+(.+)$/);if(!match||match[2].length>140)throw Error('Use timestamp followed by chapter title.');return {start:parseLessonTime(match[1]),title:match[2]};});
 if(chapters.some((chapter,index)=>index>0&&chapter.start<=chapters[index-1].start))throw Error('Chapter times must be in ascending order without duplicates.');
 return chapters;
}
export function formatLessonTime(seconds:number){
 const ms=Math.round(seconds*1000),h=Math.floor(ms/3600000),m=Math.floor(ms/60000)%60,s=Math.floor(ms/1000)%60;
 return [h,m,s].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0');
}
export function parseCaptionFile(value:unknown):CaptionCue[]{
 if(typeof value!=='string'||value.length>100000)throw Error('Caption file exceeds the supported size.');
 const raw=value.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(!/^WEBVTT(?:[ \t].*)?\n\n/.test(raw))throw Error('Upload a plain-text WebVTT file.');
 const blocks=raw.split(/\n[ \t]*\n+/).slice(1),cues:CaptionCue[]=[];
 for(const block of blocks){const lines=block.split('\n');if(/^NOTE(?:\s|$)/.test(lines[0]))continue;
 const timing=lines[0].includes('-->')?lines.shift():lines[1]?.includes('-->')?(lines.shift(),lines.shift()):null;
 const match=timing?.match(/^(\d{2,3}:\d{2}(?::\d{2})?\.\d{3})\s+-->\s+(\d{2,3}:\d{2}(?::\d{2})?\.\d{3})(?:\s+.*)?$/);
 if(!match)throw Error('Unsupported WebVTT cue or style block.');
 const start=parseLessonTime(match[1]),end=parseLessonTime(match[2]),text=lines.join('\n').trim();
 if(end<=start||!text||text.length>1000||/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)||text.includes('-->'))throw Error('Caption cues must have valid times and plain text (no HTML or styling).');
 cues.push({start,end,text:text.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,entity:string)=>(({amp:'&',lt:'<',gt:'>',nbsp:'\u00a0',lrm:'\u200e',rlm:'\u200f'} as Record<string,string>)[entity]??_))});if(cues.length>2000)throw Error('Use up to 2,000 caption cues per language.');
 }
 if(!cues.length)throw Error('The caption file has no cues.');return cues.sort((a,b)=>a.start-b.start||a.end-b.end);
}
export function makeCaptionFile(cues:CaptionCue[]){return 'WEBVTT\n\n'+cues.map(c=>formatLessonTime(c.start)+' --> '+formatLessonTime(c.end)+'\n'+c.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')).join('\n\n')+'\n';}
export function validateVideoLesson(value:unknown):VideoLesson{
 if(!value||typeof value!=='object')throw Error('Invalid lesson details.');
 const v=value as {sequence?:unknown;chapters?:unknown;tracks?:unknown};
 const sequence=v.sequence===null||v.sequence===''?null:v.sequence;
 if(sequence!==null&&(typeof sequence!=='number'||!Number.isInteger(sequence)||sequence<1||sequence>10000))throw Error('Lesson position must be between 1 and 10,000.');
 if(!Array.isArray(v.tracks)||v.tracks.length>4)throw Error('Upload up to four caption languages.');
 const languages=new Set<string>();const tracks=v.tracks.map(track=>{
 if(!track||typeof track!=='object')throw Error('Invalid caption track.');
 const t=track as {language?:unknown;label?:unknown;vtt?:unknown};
 const language=typeof t.language==='string'?t.language.trim().toLowerCase():'',label=typeof t.label==='string'?t.label.trim():'';
 if(!/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/.test(language)||!label||label.length>60||languages.has(language))throw Error('Use unique language codes, such as en or hi, and a label.');
 languages.add(language);return {language,label,cues:parseCaptionFile(t.vtt)};
 });
 const lesson={sequence:sequence as number|null,chapters:parseLessonChapters(v.chapters),tracks};
 if(new TextEncoder().encode(JSON.stringify(lesson)).byteLength>95000)throw Error('Combined lesson text exceeds the supported limit.');
 return lesson;
}
export function editableLesson(lesson:VideoLesson){return {sequence:lesson.sequence,chapters:lesson.chapters.map(c=>formatLessonTime(c.start).replace(/\.000$/,'')+' '+c.title).join('\n'),tracks:lesson.tracks.map(t=>({language:t.language,label:t.label,vtt:makeCaptionFile(t.cues)}))};}
