import { apiPath, clientId, filesIdentity, privateHeaders, scope } from '@/lib/resources/my-files-2-oidc';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const identity = filesIdentity(request);
  if (!identity) return Response.json({ error:'service_unavailable' },{ status:503,headers:privateHeaders });
  return Response.json({
    subject:identity.origin+apiPath,
    links:[{ rel:'http://openid.net/specs/connect/1.0/issuer',href:identity.issuer }],
    properties:{ 'http://opencloud.eu/ns/oidc/client_id':clientId,'http://opencloud.eu/ns/oidc/scopes':scope }
  },{ headers:privateHeaders });
}
