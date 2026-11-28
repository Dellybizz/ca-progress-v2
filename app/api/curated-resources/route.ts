import {listCuratedResources} from '@/lib/resources/curated-service';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    return Response.json(await listCuratedResources(), {headers: {'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*'}});
  } catch {
    return Response.json({error: 'The library is temporarily unavailable.'}, {status: 503});
  }
}
