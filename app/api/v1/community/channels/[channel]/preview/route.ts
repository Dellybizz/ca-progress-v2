import { NextResponse } from "next/server";
import { getPhase7CommunityChannelModel } from "@/lib/community/phase7";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ channel: string }> }) {
  const { channel } = await params;
  const headers = { "Cache-Control": "private, no-store" };
  if (channel.length > 128) return NextResponse.json({ error: "Chat unavailable" }, { status: 404, headers });

  const model = await getPhase7CommunityChannelModel(channel);
  if (model.mode !== "ready") {
    return NextResponse.json({ error: "Chat unavailable" }, { status: model.mode === "guest" ? 401 : 404, headers });
  }
  return NextResponse.json({ ...model, groups: [] }, { headers });
}
