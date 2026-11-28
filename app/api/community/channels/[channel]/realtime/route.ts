import { getCommunityChannelAccess } from "@/lib/community/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ channel: string }> }) {
  if (request.headers.get("x-ca-internal-realtime") !== "1") {
    return new Response("WebSocket upgrade required.", { status: 426 });
  }
  const { channel } = await params;
  const access = await getCommunityChannelAccess(channel);
  return access.allowed ? new Response(null, { status: 204 }) : new Response(access.reason, { status: access.status });
}
