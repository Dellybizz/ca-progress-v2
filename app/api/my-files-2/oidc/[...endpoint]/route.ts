import { randomBytes } from 'node:crypto';
import { getCloudflareRequestAuth } from '@/lib/auth/cloudflare';
import { loginPathFor } from '@/lib/auth/navigation';
import { getHotD1Database } from '@/lib/data/d1/runtime';
import { clientId, filesIdentity, isFilesSameOrigin, privateHeaders, scope, sha256, signFilesToken, signingKey } from '@/lib/resources/my-files-2-oidc';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ endpoint:string[] }> };
const json = (data: unknown, status = 200) => Response.json(data,{ status,headers:privateHeaders });
const fault = (error: string, status = 400) => json({ error },status);
const redirect = (url: URL) => new Response(null,{ status:302,headers:{ ...privateHeaders,Location:url.href,'Referrer-Policy':'no-referrer' } });

export async function GET(request: Request,{ params }: Context) {
  const config = filesIdentity(request);
  if (!config) return fault('service_unavailable',503);
  const path = (await params).endpoint.join('/');
  if (path === '.well-known/openid-configuration') {
    return json({
      issuer:config.issuer,
      authorization_endpoint:config.issuer+'/authorize',
      token_endpoint:config.issuer+'/token',
      jwks_uri:config.issuer+'/jwks',
      response_types_supported:['code'],
      response_modes_supported:['query'],
      grant_types_supported:['authorization_code'],
      subject_types_supported:['public'],
      id_token_signing_alg_values_supported:['ES256'],
      code_challenge_methods_supported:['S256'],
      token_endpoint_auth_methods_supported:['none'],
      scopes_supported:scope
    });
  }
  if (path === 'jwks') return json({ keys:[signingKey(config.secret).publicJwk] });
  if (path !== 'authorize') return fault('not_found',404);

  const url = new URL(request.url);
  const query = url.searchParams;
  const callback = query.get('redirect_uri') ?? '';
  const challenge = query.get('code_challenge') ?? '';
  const state = query.get('state') ?? '';
  const nonce = query.get('nonce') ?? '';
  const requestedScopes = (query.get('scope') ?? '').split(' ');
  if (query.get('client_id') !== clientId || !config.redirects.includes(callback) ||
    query.get('response_type') !== 'code' || ![null,'query'].includes(query.get('response_mode')) ||
    query.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
    !state || state.length > 256 || nonce.length > 256 || !requestedScopes.includes('openid') ||
    requestedScopes.some(value=>!scope.includes(value))) return fault('invalid_request');

  const destination = new URL(callback);
  const auth = await getCloudflareRequestAuth();
  if (!auth.session || auth.session.clientKind !== 'web' || !auth.applicationUserId) {
    if (query.get('prompt') === 'none') {
      destination.searchParams.set('error','login_required');
      destination.searchParams.set('state',state);
      return redirect(destination);
    }
    return redirect(new URL(loginPathFor(url.pathname + url.search),config.origin));
  }

  const code = randomBytes(32).toString('base64url');
  const db = getHotD1Database();
  const now = Math.floor(Date.now()/1000);
  await db.batch([
    db.prepare('DELETE FROM my_files_2_authorization_codes WHERE expires_at<=?1').bind(now),
    db.prepare(`INSERT INTO my_files_2_authorization_codes
      (code_hash,session_id,user_id,redirect_uri,code_challenge,nonce,expires_at) VALUES(?1,?2,?3,?4,?5,?6,?7)`)
      .bind(sha256(code),auth.session.sessionId,auth.applicationUserId,callback,challenge,nonce || null,now+90)
  ]);
  destination.searchParams.set('code',code);
  destination.searchParams.set('state',state);
  return redirect(destination);
}

export async function POST(request: Request,{ params }: Context) {
  const config = filesIdentity(request);
  if (!config) return fault('service_unavailable',503);
  if ((await params).endpoint.join('/') !== 'token') return fault('not_found',404);
  if (!isFilesSameOrigin(request,config.origin)) return fault('invalid_request',403);
  if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return fault('invalid_request');
  const input = new URLSearchParams(await request.text());
  const code = input.get('code') ?? '';
  const verifier = input.get('code_verifier') ?? '';
  const callback = input.get('redirect_uri') ?? '';
  if (input.get('grant_type') !== 'authorization_code' || input.get('client_id') !== clientId ||
    !/^[A-Za-z0-9_-]{43}$/.test(code) || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
    !config.redirects.includes(callback)) return fault('invalid_grant');

  const auth = await getCloudflareRequestAuth();
  if (!auth.session || auth.session.clientKind !== 'web' || !auth.applicationUserId) return fault('invalid_grant');
  const now = Math.floor(Date.now()/1000);
  const consumed = await getHotD1Database().prepare(`DELETE FROM my_files_2_authorization_codes
    WHERE code_hash=?1 AND session_id=?2 AND user_id=?3 AND redirect_uri=?4 AND code_challenge=?5 AND expires_at>?6
    RETURNING nonce`).bind(sha256(code),auth.session.sessionId,auth.applicationUserId,callback,sha256(verifier),now).first<{nonce:string|null}>();
  if (!consumed) return fault('invalid_grant');

  const sessionExpiry = Math.floor(Date.parse(auth.session.expiresAt)/1000);
  const expiresAt = Math.min(now+300,sessionExpiry);
  if (!Number.isFinite(expiresAt) || expiresAt<=now) return fault('invalid_grant');
  // The client keeps a token for OIDC state. CA file APIs still independently
  // require the HttpOnly session cookie on every call.
  const accessToken = signFilesToken(config,{ iss:config.issuer,sub:auth.applicationUserId,aud:config.issuer+'/client-state',
    iat:now,exp:expiresAt,jti:randomBytes(16).toString('base64url') });
  return json({
    access_token:accessToken,
    token_type:'Bearer',
    expires_in:expiresAt-now,
    scope:scope.join(' '),
    id_token:signFilesToken(config,{ iss:config.issuer,sub:auth.applicationUserId,aud:clientId,iat:now,exp:expiresAt,
      ...(consumed.nonce ? { nonce:consumed.nonce } : {}) })
  });
}
