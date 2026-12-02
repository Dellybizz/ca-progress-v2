import { optionalUser } from "@/lib/auth/server";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { createStudentAnalytics } from "@/lib/academic/student-data/service.mjs";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await optionalUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401, headers });
  const analytics = createStudentAnalytics({ db: getD1RuntimeDatabase() });
  return Response.json(await analytics.readActivity({ id: user.id }), { headers });
}
