import { optionalUser } from "@/lib/auth/server";
import { getResourceR2Bucket } from "@/lib/resources/r2";

export const dynamic = "force-dynamic";

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_BACKUPS = 40;
type BackupObject = { key: string; size: number; uploaded: Date; customMetadata?: Record<string,string> };
type BackupBucket = ReturnType<typeof getResourceR2Bucket> & {
  list(options: {prefix: string; limit: number; include: ["customMetadata"]}): Promise<{objects: BackupObject[]; truncated: boolean}>;
};
const idPattern = /^[a-zA-Z0-9-]{1,80}$/;
const json = (body: unknown, status = 200) => Response.json(body, {status, headers: {"Cache-Control":"private, no-store"}});
const prefixFor = (owner: string) => `notes-2/backups/${encodeURIComponent(owner)}/`;
const bucketFor = () => getResourceR2Bucket() as BackupBucket;

export async function GET(request: Request) {
  const identity = await optionalUser();
  if (!identity) return json({error:"Sign in to CA Progress to access your backups."},401);
  const id = new URL(request.url).searchParams.get("id");
  const prefix = prefixFor(identity.id);
  const bucket = bucketFor();
  if (id !== null) {
    if (!idPattern.test(id)) return json({error:"Invalid notebook ID."},400);
    const object = await bucket.get(prefix + id);
    if (!object) return json({error:"Backup not found."},404);
    return new Response(object.body, {headers:{
      "Content-Type":"application/zip",
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff",
      "Content-Disposition":'attachment; filename="notebook.brainotes"'
    }});
  }
  const {objects} = await bucket.list({prefix,limit:MAX_BACKUPS,include:["customMetadata"]});
  return json({backups:objects.map((object) => ({
    id:object.key.slice(prefix.length), name:object.customMetadata?.name || "Notebook",
    size:object.size, updated:object.uploaded.toISOString()
  })).sort((a,b)=>b.updated.localeCompare(a.updated))});
}

export async function PUT(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) return json({error:"Start the backup from the CA Progress editor."},403);
  const identity = await optionalUser();
  if (!identity) return json({error:"Sign in to CA Progress to back up a notebook."},401);
  const id = url.searchParams.get("id") ?? "";
  if (!idPattern.test(id)) return json({error:"Invalid notebook ID."},400);
  const length = Number(request.headers.get("content-length"));
  if (length > MAX_BYTES) return json({error:"This notebook exceeds the 25 MB backup limit."},413);
  const reader = request.body?.getReader();
  if (!reader) return json({error:"Missing notebook archive."},400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return json({error:"This notebook exceeds the 25 MB backup limit."},413);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  if (size < 22 || bytes[0] !== 80 || bytes[1] !== 75 || bytes[2] !== 3 || bytes[3] !== 4) {
    return json({error:"Invalid notebook archive."},400);
  }
  const prefix = prefixFor(identity.id);
  const key = prefix + id;
  const bucket = bucketFor();
  const list = await bucket.list({prefix,limit:MAX_BACKUPS,include:["customMetadata"]});
  if (list.objects.length >= MAX_BACKUPS && !list.objects.some((object) => object.key === key)) {
    return json({error:"This account has reached its notebook backup limit."},409);
  }
  const name = (url.searchParams.get("name") || "Notebook").trim().slice(0,120) || "Notebook";
  await bucket.put(key, bytes, {httpMetadata:{contentType:"application/zip", cacheControl:"private, no-store"},
    customMetadata:{name}});
  return json({saved:true});
}
