import type { NextRequest } from 'next/server';
import * as graph from '@/lib/resources/my-files-2/graph';
import * as beta from '@/lib/resources/my-files-2/graph-beta';
import * as dav from '@/lib/resources/my-files-2/dav';
import * as oidc from '@/lib/resources/my-files-2/oidc';
import * as webfinger from '@/lib/resources/my-files-2/webfinger';
import * as capabilities from '@/lib/resources/my-files-2/capabilities';
import * as settings from '@/lib/resources/my-files-2/settings';
import * as session from '@/lib/resources/my-files-2/session';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{path:string[]}> };

async function dispatch(request: NextRequest,{params}:Context) {
  const {path} = await params;
  const method = request.method;
  const [first,second,third,fourth,fifth] = path;
  const joined = path.join('/');
  if (first==='graph') {
    const context={params:Promise.resolve({segments:path.slice(2)})};
    if (second==='v1beta1' && method==='GET') return beta.GET(request,context);
    if (second==='v1beta1' && method==='POST' && path.slice(2).join('/')==='search/query') return graph.POST(request,context);
    if (second==='v1.0') {
      if (method==='GET') return graph.GET(request,context);
      if (method==='POST') return graph.POST(request,context);
      if (method==='PATCH') return graph.PATCH(request,context);
      if (method==='DELETE') return graph.DELETE(request,context);
    }
  }
  if(first==='dav'&&second==='meta'&&third&&fourth==='v')return dav.versions(request,third,path.slice(4));
  if(first==='dav'&&second==='spaces'&&third==='trash-bin'&&fourth==='personal')return dav.trash(request,path.slice(4));
  if (first==='dav' && second==='spaces' && third) {
    const segments=third==='personal'?path.slice(3):await dav.resolveIdPath(third,path.slice(3));
    if(!segments)return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
    const context={params:Promise.resolve({segments})};
    if (method==='GET') return dav.GET(request,context);
    if (method==='POST') return dav.POST(request,context);
    if (method==='PUT') return dav.PUT(request,context);
    if (method==='OPTIONS') return dav.OPTIONS();
  }
  if (first==='oidc') {
    const context={params:Promise.resolve({endpoint:path.slice(1)})};
    if (method==='GET') return oidc.GET(request,context);
    if (method==='POST') return oidc.POST(request,context);
  }
  if (method==='GET') {
    if (joined==='.well-known/webfinger') return webfinger.GET(request);
    if (joined==='ocs/v1.php/cloud/capabilities') return capabilities.GET(request);
    if (joined==='session') return session.GET(request);
  }
  if (method==='POST' && first==='api' && second==='v0' && third==='settings' && fourth && !fifth) {
    return settings.POST(request,{params:Promise.resolve({operation:fourth})});
  }
  return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
}

export { dispatch as GET,dispatch as POST,dispatch as PATCH,dispatch as DELETE,dispatch as PUT,dispatch as OPTIONS };
