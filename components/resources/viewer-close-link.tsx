'use client';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {ViewerIcon} from '@/components/viewers/viewer-icon';
import {resourceReturn,safeViewerOrigin,trackedViewerOrigin} from '@/lib/resources/preview-navigation';

export function ViewerCloseLink({fallback='/resources',label='Close PDF'}:{fallback?:string;label?:string}){
 const router=useRouter(),query=useSearchParams();
 const explicit=safeViewerOrigin(query.get('from'));
 const href=resourceReturn(explicit,fallback);
 return <Link href={href} className="pdf-preview-close" aria-label={label} title={label} onClick={event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
  const current=window.location.pathname+window.location.search+window.location.hash;
  const tracked=trackedViewerOrigin(current);
  if(tracked&&(!explicit||tracked===explicit)&&window.history.length>1){event.preventDefault();router.back();return;}
  if(explicit)return;
  let referrer:string|null=null;
  try{const url=new URL(document.referrer);if(url.origin===window.location.origin)referrer=safeViewerOrigin(url.pathname+url.search+url.hash);}catch{/* Direct entry. */}
  const destination=tracked||referrer;
  if(destination){event.preventDefault();router.push(destination);}
 }}><ViewerIcon name="x" size={18}/></Link>;
}
