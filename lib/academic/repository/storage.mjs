export const DOCUMENT_STORAGE = Object.freeze({
  binding: "USER_RESOURCES_R2",
  original: "academic-repository/v1/source-archive",
  extraction: "academic-repository/v1/extracted-assets",
  edition: "academic-repository/v1/generated-pdfs",
  temporary: "academic-repository/v1/temporary-processing",
  privateSubmission: "academic-repository/v1/student-submissions",
  structured: "DB",
  maxPdfBytes: 12 * 1024 * 1024,
});

export function documentObjectKey(role, digest) {
  if (!["original", "extraction", "edition"].includes(role) || !/^[a-f0-9]{64}$/.test(digest)) {
    throw new TypeError("Invalid repository object identifier");
  }
  return `${DOCUMENT_STORAGE[role]}/sha256/${digest.slice(0, 2)}/${digest}${role === "extraction" ? ".zip" : ".pdf"}`;
}

export async function putImmutable(bucket, key, bytes, digest, contentType) {
  const written = await bucket.put(key, bytes, {
    onlyIf: new Headers({ "If-None-Match": "*" }),
    sha256: digest,
    httpMetadata: { contentType, cacheControl: "private, no-store" },
  });
  if (written) return;
  const existing = await bucket.head(key);
  const checksum = existing?.checksums?.sha256;
  const existingDigest = checksum && Array.from(new Uint8Array(checksum), n => n.toString(16).padStart(2, "0")).join("");
  if (existing?.size !== bytes.byteLength || existingDigest !== digest) {
    throw new Error("Repository object checksum mismatch");
  }
}
