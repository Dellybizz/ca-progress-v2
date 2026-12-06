import { getCloudflareContext } from "@opennextjs/cloudflare";
import { resolveAnswerReference } from "@/lib/academic/answers/reference.mjs";
import { createDocumentRepository } from "@/lib/academic/repository/service.mjs";
import { getQuestionBankContext } from "@/lib/academic/question-bank/server.mjs";
import { createPracticePlayer } from "@/lib/academic/practice-player/service.mjs";

export async function GET(request) {
  const { actor, bank, db } = await getQuestionBankContext();
  const params = new URL(request.url).searchParams;
  const attempt = params.get("attempt");
  const item = params.get("item");
  const answer = params.get("answer") === "1";
  const practiceItem = params.get("practiceItem");
  const playerSession = params.get("playerSession");
  const pin = params.get("answerId");
  const playerPdf = answer && playerSession && params.has("pdf") && pin;
  const getPlayerPdfAnswer = () => createPracticePlayer({db}).answerForPdf(actor?.id,playerSession,Number(params.get("ordinal")),pin);
  let result;
  if (playerSession) {
    if (playerPdf && !attempt && !item && !practiceItem) result = await getPlayerPdfAnswer();
  } else if (attempt && item) {
    result = answer ? await bank.getReleasedTestAnswer(actor, attempt, item) : await bank.getTestQuestion(actor, attempt, item);
  } else if (answer && practiceItem) {
    result = await bank.getPracticeAnswer(actor, practiceItem, params.get("answerId"));
  } else if (!answer && params.has("question") && Number.isSafeInteger(Number(params.get("revision")))) {
    const id=params.get("question"), revision=Number(params.get("revision"));
    const visible=await db.prepare("SELECT 1 FROM cp_public_question_headers WHERE question_id=? AND revision=?").bind(id,revision).first();
    if(visible) result = await bank.getQuestion(id,revision);
  }
  if (answer && result) {
    if (pin && pin !== result.id) result = null;
    else {
      const ref = await resolveAnswerReference(db,result);
      if (params.has("pdf")) {
        if (!ref || !pin) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
        try {
          const {env}=getCloudflareContext();
          const repository=createDocumentRepository({db,bucket:env.USER_RESOURCES_R2});
          const file=await repository.retrieve(null,ref.documentId);
          if (!file.body || file.sha256!==ref.sha256 || file.contentType!=="application/pdf") {
            await file.body?.cancel();
            return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
          }
          const current=playerPdf ? await getPlayerPdfAnswer()
            : attempt && item ? await bank.getReleasedTestAnswer(actor,attempt,item) : await bank.getPracticeAnswer(actor,practiceItem,pin);
          if (current?.id!==pin) {
            await file.body.cancel();
            return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
          }
          return new Response(file.body,{headers:{"Content-Type":"application/pdf","Cache-Control":"private, no-store",
            "Content-Security-Policy":"sandbox","X-Content-Type-Options":"nosniff"}});
        } catch {
          return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
        }
      }
      if (ref) {
        const scope=new URLSearchParams(attempt && item ? {attempt,item} : {practiceItem});
        scope.set("answer","1");
        scope.set("answerId",ref.answerId);
        scope.set("pdf","1");
        result={...result,reference:{answerId:ref.answerId,answerVersion:ref.answerVersion,documentId:ref.documentId,
          documentVersion:ref.documentVersion,page:ref.page,href:"?"+scope.toString()+"#page="+ref.page}};
      }
    }
  }
  return Response.json(result ?? { error: "Question or answer unavailable." }, {
    status: result ? 200 : 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site"
    || request.headers.get("x-ca-practice-reveal") !== "1") return new Response(null, { status: 403 });
  const { actor, bank } = await getQuestionBankContext();
  const params = new URL(request.url).searchParams;
  const id = params.get("question");
  const revision = Number(params.get("revision"));
  const answer = actor && id && Number.isSafeInteger(revision) && revision > 0
    ? await bank.revealQuestionInPractice(actor, id, revision) : null;
  return Response.json(answer ?? { error: "Solution unavailable." }, {
    status: answer ? 200 : 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}
