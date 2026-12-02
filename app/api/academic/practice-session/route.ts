import { getStudentContext } from "@/lib/academic/student-context";
import { practiceOwner } from "@/lib/academic/practice-bank/page-data";
import { createPracticeBank } from "@/lib/academic/practice-bank/service.mjs";
import { parseFilters } from "@/lib/academic/practice-bank/filters.mjs";
import { bankHref, type SearchParams } from "@/lib/academic/practice-bank/urls";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { boundedBytes } from "@/lib/resources/inspection";

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") {
    return new Response("Invalid request.", { status: 403 });
  }
  const params: SearchParams = {};
  for (const key of new Set(url.searchParams.keys())) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    const values = url.searchParams.getAll(key);
    params[key] = values.length === 1 ? values[0] : values;
  }
  const move = (path: string) => new Response(null, {
    status: 303, headers: { Location: path, "Cache-Control": "private, no-store" },
  });
  const error = (kind: string) => move(bankHref(params, { error: kind }) + "#custom-practice");
  const owner = await practiceOwner(await getStudentContext());
  if (!owner) return move("/login?next=" + encodeURIComponent(bankHref(params)));
  try {
    if (!request.body || !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return error("save");
    const form = new URLSearchParams(new TextDecoder().decode(await boundedBytes(request.body, 4096)));
    if (form.get("mode") === "independent" && !params.category) {
      params.target = "";
      delete params.applicability;
      delete params.difficulty;
      delete params.priority;
    }
    const filters = parseFilters(params);
    if (form.get("verified") === "1") filters.answer = "verified";
    const id = await createPracticeBank({ db: getD1RuntimeDatabase() })
      .createSession(owner, filters, Number(form.get("count")), form.get("requestKey") ?? "");
    return id ? move(`/practice/session/${id}`) : error("empty");
  } catch (failure) {
    console.error("Practice selection could not be saved", { type: failure instanceof Error ? failure.name : "unknown" });
    return error("save");
  }
}
