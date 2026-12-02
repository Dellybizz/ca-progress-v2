import { getQuestionBankContext } from "@/lib/academic/question-bank/server.mjs";

export async function GET(request) {
  const { actor, bank } = await getQuestionBankContext();
  const params = new URL(request.url).searchParams;
  const attempt = params.get("attempt");
  const item = params.get("item");
  const answer = params.get("answer") === "1";
  const practiceItem = params.get("practiceItem");
  let result;
  if (attempt && item) {
    result = answer ? await bank.getReleasedTestAnswer(actor, attempt, item) : await bank.getTestQuestion(actor, attempt, item);
  } else if (answer && practiceItem) {
    result = await bank.getPracticeAnswer(actor, practiceItem);
  } else if (!answer && params.has("question") && Number.isSafeInteger(Number(params.get("revision")))) {
    result = await bank.getQuestion(params.get("question"), Number(params.get("revision")));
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
