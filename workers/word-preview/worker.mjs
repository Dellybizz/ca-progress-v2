const appOrigins=["https://caprogress.in","https://caprogress.zanisheluxe.in","https://ca-progress-v2.habeebaasif622.workers.dev"];
const types={html:'text/html; charset=utf-8',mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8',wasm:'application/wasm',woff2:'font/woff2',json:'application/json',md:'text/plain; charset=utf-8',txt:'text/plain; charset=utf-8'};
const prefix='/viewers/word/';
const wordPreviewWorker = {
 async fetch(request, env){
  const {pathname}=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method)||!pathname.startsWith(prefix))return new Response(null,{status:404});
  const asset=pathname.slice(prefix.length);
  if(!/^(?:index\.html|viewer\.mjs|0\.91\.0\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+)$/.test(asset)||asset.split('/').some(part=>part==='.'||part==='..'))return new Response(null,{status:404});
  const type=types[asset.split('.').pop()];
  if(!type)return new Response(null,{status:404});
  const assetUrl=new URL('/'+asset,request.url);
  const upstream=await env.WORD_ASSETS.fetch(new Request(assetUrl,{method:request.method}));
  if(upstream.status!==200||upstream.headers.get('content-type')?.split(';')[0]==='text/html'&&!asset.endsWith('.html'))return new Response(null,{status:404});
  return new Response(upstream.body,{headers:{
   'Content-Type':type,
   'X-Content-Type-Options':'nosniff',
   'Referrer-Policy':'no-referrer',
   'Cache-Control':asset.startsWith('0.91.0/')?'public, max-age=31536000, immutable':'public, max-age=0, must-revalidate',
   'Timing-Allow-Origin':appOrigins.join(', '),
   'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' blob: data:; style-src 'unsafe-inline'; frame-ancestors "+appOrigins.join(" ")+"; form-action 'none'; base-uri 'none'",
  }});
 }
};

export default wordPreviewWorker;
