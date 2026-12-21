const RETURN_KEY='ca-viewer-origin';
const INTERNAL_ORIGIN='https://ca-progress.invalid';
export function isViewerRoute(pathname:string){
 return /^\/resources\/(?:library\/[^/]+|videos\/[^/]+\/view|[^/]+\/view)\/?$/.test(pathname);
}
/** Accept only a local page, never an external URL, API, auth route or another viewer. */
export function safeViewerOrigin(value:string|null|undefined){
 if(!value||!value.startsWith('/')||value.startsWith('//')||value.includes('\\')||Array.from(value).some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127)||/%(?:2f|5c|00|0a|0d)/i.test(value.split(/[?#]/)[0]))return null;
 try{
  const url=new URL(value,INTERNAL_ORIGIN);
  if(url.origin!==INTERNAL_ORIGIN||isViewerRoute(url.pathname)||/^\/(?:api|login|logout|auth|onboarding|viewers|resource-preview|notes-2\/app)(?:\/|$)/i.test(url.pathname))return null;
  return url.pathname+url.search+url.hash;
 }catch{return null;}
}
export function resourceReturn(value:string|null,fallback='/resources'){return safeViewerOrigin(value)??fallback;}
export function viewerHref(path:string,origin:string|null|undefined,label?:string){
 const from=safeViewerOrigin(origin);
 if(!from)return path;
 const url=new URL(path,INTERNAL_ORIGIN);
 if(url.origin!==INTERNAL_ORIGIN||!isViewerRoute(url.pathname))return path;
 url.searchParams.set('from',from);
 if(label)url.searchParams.set('label',label.slice(0,100));
 return url.pathname+url.search+url.hash;
}
export function resourceViewHref(id:string,label?:string){
 const path='/resources/'+encodeURIComponent(id)+'/view';
 return viewerHref(path,window.location.pathname+window.location.search+window.location.hash,label);
}
/** Keep the genuine origin for links coming from any student or staff page. */
export function rememberViewerOrigin(previous:string,current:string){
 const origin=safeViewerOrigin(previous);
 if(!origin)return;
 try{sessionStorage.setItem(RETURN_KEY,JSON.stringify({current,origin}));}catch{/* Explicit from links still work. */}
}
export function trackedViewerOrigin(current:string){
 try{
  const entry=JSON.parse(sessionStorage.getItem(RETURN_KEY)||'null');
  return entry?.current===current?safeViewerOrigin(entry.origin):null;
 }catch{return null;}
}
