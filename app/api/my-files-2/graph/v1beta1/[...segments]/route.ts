import type { NextRequest } from 'next/server';
import { GET as readGraph } from '@/app/api/my-files-2/graph/v1.0/[...segments]/route';
import { getStudentContext } from '@/lib/academic/student-context';
import { privateHeaders } from '@/lib/resources/my-files-2-oidc';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ segments:string[] }> };

export async function GET(request: NextRequest, context: Context) {
  const { segments } = await context.params;
  if (segments.join('/') === 'roleManagement/permissions/roleDefinitions') {
    const student = await getStudentContext();
    if (student.mode !== 'ready' || !student.userId) return new Response(null,{ status:401,headers:privateHeaders });
    return Response.json([],{ headers:privateHeaders });
  }
  return readGraph(request,context);
}
