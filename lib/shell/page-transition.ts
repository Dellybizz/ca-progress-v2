import { parseMotionTime } from "../design/motion-duration.mjs";

// One route identity for top-level, nested and URL-controlled page tabs.
// Search/filter text and hash changes are not page switches.
export function pageTransitionKey(pathname:string,search:Pick<URLSearchParams,'get'>){
 return JSON.stringify([pathname,search.get('tab')??(pathname==='/my-study-files'?'my':''),search.get('fmView')??'all',search.get('view')??'',search.get('section')??'']);
}
type Bounds={left:number;top:number;right:number;bottom:number};
export function transitionBounds(rect:Bounds,width:number,height:number,headerBottom=0,footerTop=height){
 const left=Math.max(0,rect.left),top=Math.max(0,rect.top,headerBottom);
 const right=Math.min(width,rect.right),bottom=Math.min(height,rect.bottom,footerTop);
 return right>left&&bottom>top?{left,top,width:right-left,height:bottom-top}:null;
}

// An independent, non-interactive layer. Never animate the actual page, header,
// editor or scroll container, and never wait for animation completion to route.
export function playPageTransition(doc:Document,win:Window,content:HTMLElement){
 const header=doc.querySelector<HTMLElement>('.app-main > .topbar, .public-header');
 const footer=doc.querySelector<HTMLElement>('.mobile-bottom-nav');
 const bounds=transitionBounds(content.getBoundingClientRect(),win.innerWidth,win.innerHeight,
  header?.getBoundingClientRect().bottom??0,footer&&footer.getBoundingClientRect().height>0?footer.getBoundingClientRect().top:win.innerHeight);
 if(!bounds)return;
 const duration=parseMotionTime(win.getComputedStyle(doc.documentElement).getPropertyValue('--motion-base'));
 if(!duration)return;
 const layer=doc.createElement('div');
 layer.className='app-page-transition';
 layer.setAttribute('aria-hidden','true');
 Object.assign(layer.style,{left:bounds.left+'px',top:bounds.top+'px',width:bounds.width+'px',height:bounds.height+'px'});
 const remove=()=>{win.clearTimeout(expiry);layer.remove();};
 const expiry=win.setTimeout(remove,duration+60);
 layer.addEventListener('animationend',remove,{once:true});
 doc.body.append(layer);
 return remove;
}
