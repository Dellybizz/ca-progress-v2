import { preparedDocument } from "../ingestion/prepared.mjs";
import { validateSubmission } from "./contract.mjs";

export async function publishPreparedUpload({ repository, publication, inspect }, actor, { filename, bytes, submission }) {
  if (!actor.capabilities.includes("academic.publish") || !actor.capabilities.includes("academic.edit")) {
    throw Object.assign(new Error("Academic publishing permission required"), {status:403});
  }
  const { document, manifest, rightsEvidence } = submission ?? {};
  if (typeof rightsEvidence !== "string" || !rightsEvidence.trim() || rightsEvidence.length > 2048) {
    throw new Error("Record publication rights for the exact PDF");
  }
  const input=preparedDocument({...document,filename});
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),byte=>byte.toString(16).padStart(2,"0")).join("");
  if (manifest?.sha256!==sha256) throw new Error("The PDF checksum does not match the submission");
  const {pageCount}=await inspect(bytes);
  validateSubmission(manifest,{
    identity_key:input.identityKey,rights_state:"authorized",rights_evidence:rightsEvidence,
    document_kind:input.kind,current_original_id:"upload",official_url:input.officialUrl,
  },{role:"original",id:"upload",sha256,page_count:pageCount});

  const documentId=await repository.discover(actor,input);
  const existing=(await repository.metadata(actor,documentId)).document;
  if (existing.rights_state==="pending") {
    await repository.setRights(actor,documentId,{state:"authorized",expectedGeneration:existing.generation,evidence:rightsEvidence});
  } else if (existing.rights_state!=="authorized" || existing.rights_evidence!==rightsEvidence) {
    throw new Error("Publication rights differ from the recorded decision. Review repository rights first.");
  }
  const fileId=await repository.importFile(actor,documentId,{filename,bytes,pageCount});
  return {documentId,fileId,jobs:await publication.publish(actor,documentId,{fileId,manifest})};
}
