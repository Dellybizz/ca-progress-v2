export const EDITION_CHECKS=Object.freeze([
  "academicStructure","spacingAndMargins","pagination","cover","cornerWatermark",
  "backgroundWatermark","originalLink","attribution","publicationRights",
]);

export function editionReviewEvidence(file, review, notes) {
  const locator=review?.auditReference;
  if (review?.sha256!==file.sha256 || !Number.isSafeInteger(file.page_count) || file.page_count<1
    || review.renderedPages!==file.page_count || EDITION_CHECKS.some(check=>review.checks?.[check]!==true)
    || typeof locator!=="string" || !locator.trim() || locator.length>400) {
    throw new Error("Edition requires a complete rendered visual audit of the exact file and recorded publication checks");
  }
  return JSON.stringify({kind:"edition-visual-review-v1",sha256:file.sha256,pageCount:file.page_count,
    auditReference:locator.trim(),checks:EDITION_CHECKS,notes});
}

export function approvedEditionMatches(raw,file) {
  try {
    const review=JSON.parse(raw);
    return review.kind==="edition-visual-review-v1"&&review.sha256===file.sha256&&review.pageCount===file.page_count
      &&Boolean(review.auditReference)&&EDITION_CHECKS.every(check=>review.checks?.includes(check));
  } catch {
    return false;
  }
}
