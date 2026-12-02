import "server-only";
import { getAdminActor } from "@/lib/authorization/server";
import { hasAdminCapability } from "@/lib/authorization/capabilities.mjs";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { createQuestionBank } from "./service.mjs";

export async function getQuestionBankContext() {
  const identity = await getAdminActor();
  const actor = identity ? {
    id: identity.user.id,
    capabilities: ["academic.edit", "academic.publish"].filter(capability => hasAdminCapability(identity.role, capability)),
  } : null;
  const db = getD1RuntimeDatabase();
  return { actor, db, bank: createQuestionBank({ db }) };
}
