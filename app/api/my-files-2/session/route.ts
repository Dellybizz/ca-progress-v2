import { getStudentContext } from '@/lib/academic/student-context';
import { optionalUser } from '@/lib/auth/server';
import { loginPathFor } from '@/lib/auth/navigation';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };
const entry = '/my-study-files';

export async function GET(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Invalid request origin.' }, { status: 403, headers });
  }

  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) {
    return Response.json({
      authenticated: false,
      loginUrl: loginPathFor(entry)
    }, { status: 401, headers });
  }

  const user = await optionalUser();
  if (!user || user.id !== student.userId) {
    return Response.json({ authenticated: false, loginUrl: loginPathFor(entry) }, { status: 401, headers });
  }

  return Response.json({
    authenticated: true,
    user: { id: user.id, displayName: user.displayName || 'CA Progress student' }
  }, { headers });
}
