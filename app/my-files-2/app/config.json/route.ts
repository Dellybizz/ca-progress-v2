import { apiPath, filesIdentity, privateHeaders } from '@/lib/resources/my-files-2-oidc';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const identity = filesIdentity(request);
  if (!identity) return Response.json({ error:'service_unavailable' },{ status:503,headers:privateHeaders });
  return Response.json({
    server:identity.origin+apiPath,
    theme:identity.origin+'/my-files-2/app/themes/opencloud/theme.json',
    apps:['files','pdf-viewer','preview','search','text-editor','epub-reader'],
    applications:[],
    options:{ tokenStorageLocal:false }
  },{ headers:privateHeaders });
}
