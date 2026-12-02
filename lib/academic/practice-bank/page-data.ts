import "server-only";
import { getStudentContext } from "@/lib/academic/student-context";
import { isCurrentGuestTestUser } from "@/lib/auth/cloudflare";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { createPracticeBank } from "./service.mjs";
import { parseFilters } from "./filters.mjs";

import type { SearchParams } from "./urls";

export async function practiceOwner(context: Awaited<ReturnType<typeof getStudentContext>>) {
  return context.userId && !await isCurrentGuestTestUser(context.userId) ? context.userId : null;
}

export async function getBankContext(params:SearchParams) {
  const context = await getStudentContext();
  const service = createPracticeBank({ db: getD1RuntimeDatabase() });
  const facets = await service.facets();
  const filters = parseFilters(params);
  if (!filters.paper && typeof params.subject === "string") {
    filters.paper = facets.nodes.find(item => item.kind === "paper" && item.label === params.subject)?.id ?? "";
  }
  if (params.target === undefined) {
    filters.target = facets.attempts.find(item => (item.month === context.selection?.attemptKey || item.profileKey === context.selection?.attemptKey) &&
      item.schemeId.split(".")[0] === context.selection?.level)?.id ?? "";
  }
  const owner = await practiceOwner(context);
  return {service,facets,filters,owner};
}

export async function getBankPage(params: SearchParams) {
  const {service,facets,filters,owner}=await getBankContext(params);
  const sessionId = typeof params.session === "string" && /^[a-f0-9-]{36}$/i.test(params.session) ? params.session : null;
  const [results, session, latestSession] = await Promise.all([
    service.search(filters, owner),
    owner && sessionId ? service.session(owner, sessionId) : null,
    owner ? service.latestOpenSession(owner) : null,
  ]);
  return { canSave: Boolean(owner), facets, filters, results, session, latestSession, sessionMissing: Boolean(sessionId && !session) };
}
