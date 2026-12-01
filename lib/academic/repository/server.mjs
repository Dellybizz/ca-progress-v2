import "server-only";
import { getAdminActor } from "@/lib/authorization/server";
import { hasAdminCapability } from "@/lib/authorization/capabilities.mjs";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { getResourceR2Bucket } from "@/lib/resources/r2";
import { createDocumentRepository } from "./service.mjs";

export async function getDocumentRepositoryContext() {
  const admin = await getAdminActor();
  const actor = admin ? {
    id: admin.user.id,
    capabilities: ["academic.read", "academic.edit", "academic.publish"]
      .filter(capability => hasAdminCapability(admin.role, capability)),
  } : null;
  const repository = createDocumentRepository({ db: getD1RuntimeDatabase(), bucket: getResourceR2Bucket() });
  return { actor, repository };
}
