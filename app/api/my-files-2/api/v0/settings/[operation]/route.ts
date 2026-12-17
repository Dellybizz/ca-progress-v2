import { getStudentContext } from '@/lib/academic/student-context';
import { isFilesSameOrigin, privateHeaders } from '@/lib/resources/my-files-2-oidc';

export const dynamic = 'force-dynamic';

const settings = {
  'roles-list':{ bundles:[] },
  'assignments-list':{ assignments:[] },
  'permissions-list':{ permissions:[] }
};

export async function POST(request: Request,{ params }: { params: Promise<{ operation:string }> }) {
  if (!isFilesSameOrigin(request)) {
    return new Response(null,{ status:403,headers:privateHeaders });
  }
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) return new Response(null,{ status:401,headers:privateHeaders });
  const { operation } = await params;
  if (!Object.hasOwn(settings,operation)) return new Response(null,{ status:404,headers:privateHeaders });
  return Response.json(settings[operation as keyof typeof settings],{ headers:privateHeaders });
}
