import 'server-only';
import { createECDH, createHmac, createHash } from 'node:crypto';
import { getServerRuntimeValue } from '@/lib/cloudflare/runtime-env';

export const clientId = 'ca-progress-my-files-2';
export const apiPath = '/api/my-files-2';
export const scope = ['openid', 'profile'];
export const privateHeaders = { 'Cache-Control': 'private, no-store' };
export const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');

export function isFilesSameOrigin(request: Request, expectedOrigin = new URL(request.url).origin) {
  const origin = request.headers.get('origin');
  return origin === expectedOrigin ||
    ((origin === null || origin === 'null') && request.headers.get('sec-fetch-site') === 'same-origin');
}

export function filesIdentity(request: Request) {
  const host = getServerRuntimeValue('CA_MY_FILES_2_HOST');
  const origin = getServerRuntimeValue('CA_MY_FILES_2_ORIGIN') || (host ? 'https://' + host : '');
  const dedicatedSecret = getServerRuntimeValue('CA_MY_FILES_2_SIGNING_SECRET');
  const sessionSecret = getServerRuntimeValue('CA_AUTH_SESSION_SECRET');
  const secret = dedicatedSecret || (sessionSecret
    ? createHmac('sha256',sessionSecret).update('ca-progress/my-files-2/signing-secret/v1').digest('hex')
    : '');
  if (!origin || !secret || secret.length < 32 || new URL(request.url).origin !== origin) return null;
  const issuer = origin + apiPath + '/oidc';
  const redirects = [
    origin + '/my-files-2/app/oidc-callback.html',
    origin + '/my-files-2/app/oidc-silent-redirect.html'
  ];
  return { origin, issuer, redirects, secret };
}

export function signingKey(secret: string) {
  // Derive a deterministic scalar in [1, n-1] for P-256. The input is a dedicated key or
  // a domain-separated derivation of the existing CA Progress session secret.
  const n = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  const digest = createHmac('sha256',secret).update('ca-progress/my-files-2/id-token/v1').digest('hex');
  const scalar = Buffer.from(((BigInt('0x' + digest) % (n - 1n)) + 1n).toString(16).padStart(64,'0'),'hex');
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(scalar);
  const point = pair.getPublicKey();
  const x = point.subarray(1,33).toString('base64url');
  const y = point.subarray(33,65).toString('base64url');
  const kid = sha256(x + '.' + y);
  const publicJwk = { kty:'EC', crv:'P-256', x, y, kid, alg:'ES256', use:'sig' };
  const privateJwk = { ...publicJwk,d:scalar.toString('base64url') };
  return { publicJwk, privateJwk };
}

export async function signFilesToken(identity: NonNullable<ReturnType<typeof filesIdentity>>, claims: Record<string, unknown>) {
  const { publicJwk, privateJwk } = signingKey(identity.secret);
  // Workers Web Crypto supports native P-256 JWK signing; avoid the Node
  // KeyObject re-import path that fails in the production Workers runtime.
  const privateKey = await crypto.subtle.importKey('jwk',privateJwk,{ name:'ECDSA',namedCurve:'P-256' },false,['sign']);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const payload = encode({ alg:'ES256', kid:publicJwk.kid, typ:'JWT' }) + '.' + encode(claims);
  const signature = await crypto.subtle.sign({ name:'ECDSA',hash:'SHA-256' },privateKey,new TextEncoder().encode(payload));
  return payload + '.' + Buffer.from(signature).toString('base64url');
}
