import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin:{
    contents:"export * as route from './lib/resources/my-files-2/oidc'; export { sha256 } from './lib/resources/my-files-2-oidc';",
    resolveDir:process.cwd(),loader:'ts'
  },
  bundle:true,write:false,format:'esm',platform:'node',
  plugins:[{name:'fixture-services',setup(build){
    const fixtures={
      'server-only':'',
      '@/lib/auth/cloudflare':'export const getCloudflareRequestAuth=()=>globalThis.identityFixture.auth;',
      '@/lib/cloudflare/runtime-env':'export const getServerRuntimeValue=name=>globalThis.identityFixture.config[name];',
      '@/lib/data/d1/runtime':'export const getHotD1Database=()=>globalThis.identityFixture.database;'
    };
    build.onResolve({filter:/^(server-only|@\/)/},({path})=>path in fixtures?{path,namespace:'fixture'}:undefined);
    build.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:fixtures[path]}));
  }}]
});
const { route,sha256 } = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const origin='https://files.test';
const issuer=origin+'/api/my-files-2/oidc';
const callback=origin+'/my-files-2/app/oidc-callback.html';
const clientId='ca-progress-my-files-2';
const method=(endpoint,handler,query='',init={})=>route[handler](new Request(issuer+'/'+endpoint+query,init),{
  params:Promise.resolve({endpoint:endpoint.split('/')})
});

test('OIDC handoff validates redirect, CA browser session and PKCE, signs claims, and rejects replay',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec("CREATE TABLE _ca_schema_migrations(version TEXT PRIMARY KEY,description TEXT,source_freeze_commit TEXT);");
  sqlite.exec(readFileSync('d1/migrations/0136_my_files_2_signin.sql','utf8'));
  const database={
    prepare(sql){
      let values=[];
      const statement={
        bind(...args){values=args;return statement;},
        async first(){return sqlite.prepare(sql).get(...values);},
        async run(){return sqlite.prepare(sql).run(...values);}
      };
      return statement;
    },
    async batch(statements){
      sqlite.exec('BEGIN');
      try{for(const statement of statements)await statement.run();sqlite.exec('COMMIT');}
      catch(error){sqlite.exec('ROLLBACK');throw error;}
    }
  };
  const auth={applicationUserId:'student-a',session:{sessionId:'browser-a',clientKind:'web',expiresAt:new Date(Date.now()+600_000).toISOString()}};
  globalThis.identityFixture={ config:{ CA_MY_FILES_2_ORIGIN:origin,CA_MY_FILES_2_SIGNING_SECRET:'test-secret-only-aHZjZDP1CXx8_4P' },auth:{},database };
  const verifier='a'.repeat(43);
  const authorize=new URLSearchParams({
    client_id:clientId,redirect_uri:callback,response_type:'code',response_mode:'query',scope:'openid profile',
    state:'request-state',nonce:'request-nonce',code_challenge_method:'S256',code_challenge:sha256(verifier)
  });
  const token=(code,override={})=>method('token','POST','',{
    method:'POST',headers:{ Origin:origin,'Content-Type':'application/x-www-form-urlencoded' },
    body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,code,code_verifier:verifier,redirect_uri:callback,...override})
  });
  try{
    const guest=await method('authorize','GET','?'+authorize);
    assert.equal(new URL(guest.headers.get('location')).pathname,'/login');
    assert.equal((await method('authorize','GET','?'+new URLSearchParams({...Object.fromEntries(authorize),redirect_uri:'https://foreign.test'}))).status,400);
    globalThis.identityFixture.auth=auth;
    const approval=await method('authorize','GET','?'+authorize);
    const redirect=new URL(approval.headers.get('location'));
    assert.equal(redirect.searchParams.get('state'),'request-state');
    const code=redirect.searchParams.get('code');
    globalThis.identityFixture.auth={...auth,session:{...auth.session,sessionId:'browser-b'}};
    assert.equal((await token(code)).status,400);
    globalThis.identityFixture.auth=auth;
    assert.equal((await token(code,{code_verifier:'b'.repeat(43)})).status,400);
    const response=await token(code);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    const { id_token,access_token,token_type }=await response.json();
    assert.equal(token_type,'Bearer');
    assert.equal(typeof access_token,'string');
    const [header,body,signature]=id_token.split('.');
    const claims=JSON.parse(Buffer.from(body,'base64url'));
    assert.deepEqual([claims.iss,claims.sub,claims.aud,claims.nonce],[issuer,'student-a',clientId,'request-nonce']);
    const {keys}=await (await method('jwks','GET')).json();
    assert.equal(keys[0].d,undefined);
    const key=createPublicKey({key:keys[0],format:'jwk'});
    assert.equal(verify('sha256',Buffer.from(header+'.'+body),{key,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url')),true);
    assert.equal(Buffer.from(signature,'base64url').length,64);
    const [accessHeader,accessBody,accessSignature]=access_token.split('.');
    assert.equal(JSON.parse(Buffer.from(accessBody,'base64url')).aud,issuer+'/client-state');
    assert.equal(verify('sha256',Buffer.from(accessHeader+'.'+accessBody),{key,dsaEncoding:'ieee-p1363'},Buffer.from(accessSignature,'base64url')),true);
    assert.equal((await token(code)).status,400);
  }finally{sqlite.close();}
});
