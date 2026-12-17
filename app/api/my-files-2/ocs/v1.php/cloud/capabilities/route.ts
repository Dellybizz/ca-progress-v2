import { filesIdentity, privateHeaders } from '@/lib/resources/my-files-2-oidc';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  if (!filesIdentity(request)) return new Response(null,{ status:503,headers:privateHeaders });
  return Response.json({
    ocs:{
      meta:{ status:'ok',statuscode:100,message:'OK' },
      data:{
        version:{ major:9,minor:0,micro:0,string:'9.0.0',edition:'' },
        capabilities:{ core:{ webdav_root:'dav',status:{ edition:'rolling',product:'CA Progress',productversion:'9.0.0',versionstring:'9.0.0' } },files:{ bigfilechunking:false },spaces:{ enabled:true,projects:false } }
      }
    }
  },{ headers:privateHeaders });
}
