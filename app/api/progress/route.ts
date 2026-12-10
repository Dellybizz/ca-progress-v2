import { getCloudflareContext } from "@opennextjs/cloudflare";
import { NextResponse } from "next/server";
import { optionalUser } from "@/lib/auth/server";
import { setHotProgressStages, undoHotProgressEvent } from "@/lib/data/d1/hot-screens";
import { PROGRESS_STAGES, type ProgressMutationResult, type ProgressStage } from "@/lib/progress/types";
import { APP_RELEASE_CONTRACT } from "@/config/app-release";

export const dynamic = "force-dynamic";

const VERSION_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-CA-API-Version": String(APP_RELEASE_CONTRACT.api.current),
  "X-CA-Context-Version": String(APP_RELEASE_CONTRACT.academicContext.current),
};

type Body =
  | { action: "set_stage"; chapterId: string; stage: ProgressStage; enabled: boolean }
  | { action: "set_stages"; changes: Array<{ chapterId: string; stage: ProgressStage; enabled: boolean }> }
  | { action: "undo"; eventId: string };

function cleanError(message: string) {
  if (message.includes("requires")) return message;
  if (message.includes("applicable")) return message;
  if (message.includes("newer change")) return message;
  if (message.includes("cannot be undone")) return message;
  if (message.includes("Saved Test")) return message;
  if (message.includes("CHECK constraint failed") && message.includes("expected")) return "Progress changed in another session. Refresh before saving again.";
  return "Progress could not be saved. Refresh and try again.";
}

export async function POST(request: Request) {
  const user = await optionalUser();
  if (!user) return NextResponse.json({ error: "Sign in to save progress." }, { status: 401 });

  let body: Body;
  try {
    body = await request.json() as Body;
  } catch {
    return NextResponse.json({ error: "Invalid progress request." }, { status: 400 });
  }

  try {
    if (body.action === "set_stage") {
      if (!body.chapterId || !PROGRESS_STAGES.includes(body.stage) || typeof body.enabled !== "boolean") {
        return NextResponse.json({ error: "Invalid progress stage request." }, { status: 400 });
      }
      const states=await setHotProgressStages(user.id,[body],undefined,work=>getCloudflareContext().ctx.waitUntil(work));
      return NextResponse.json(states[0] as ProgressMutationResult,{headers:VERSION_HEADERS});
    }
    if (body.action === "set_stages") {
      if (!Array.isArray(body.changes) || body.changes.length < 1 || body.changes.length > 500) return NextResponse.json({ error: "Choose between 1 and 500 progress changes." }, { status: 400 });
      for(const change of body.changes)if(!change.chapterId||!PROGRESS_STAGES.includes(change.stage)||typeof change.enabled!=="boolean")return NextResponse.json({error:"Invalid progress change."},{status:400});
      const states=await setHotProgressStages(user.id,body.changes,undefined,work=>getCloudflareContext().ctx.waitUntil(work));
      return NextResponse.json({states},{headers:VERSION_HEADERS});
    }
    if (body.action === "undo") {
      if (!body.eventId) return NextResponse.json({ error: "Choose a progress change to undo." }, { status: 400 });
      return NextResponse.json(await undoHotProgressEvent(user.id, body.eventId) as ProgressMutationResult, { headers: VERSION_HEADERS });
    }
    return NextResponse.json({ error: "Unknown progress action." }, { status: 400 });
  } catch (error) {
    const message = cleanError(error instanceof Error ? error.message : "Progress could not be saved.");
    return NextResponse.json({ error: message }, { status: /applicable|requires/.test(message) ? 403 : 409 });
  }
}
