# Phase 2.04 verified solutions and self-assessment

## Solution access

The owned Practice player fetches the solution on explicit reveal. It supports verified objective keys, explained and descriptive answers, legal provisions and alternatives, numerical workings with tables and formulas, final-answer blocks and available marking rubrics. Source, version, partial coverage and verified PDF page are shown where available. Official ICAI answers, official references and CA Progress verification have separate labels. The display uses reviewed content as stored. Missing or unpublished content shows an unavailable state, and target-attempt eligibility is rechecked for an outdated-answer state. Independent practice resolves the latest eligible answer for its question and occurrence pins.

The existing academic answer PDF route accepts the player session, item ordinal and exact answer ID for PDF requests. It verifies ownership, explicit reveal, attempt applicability, the open strict Test lock and the approved repository file and checksum. Legacy Practice and released Test PDF scopes are retained. A revoked, unapproved or link-only source does not get an in-app file link. The strict Test lock also applies to the solution and objective evaluation lookups.

## Personal work and assessment

Desktop comparison puts personal work beside the model answer. Mobile stacks both panels. It reuses the owned Notes editor and linked handwritten uploads, with an on-demand PDF preview through the existing authenticated Resource endpoint. Official answer records have no editing controls. The upload image thumbnail likewise uses the existing byte-preview endpoint.

A student can reveal, continue or mark done without submitting or assessing. Optional correctness, half-mark and confidence inputs save privately per item with the reviewed answer version ID. A revision request records a due entry in the existing queue, which is included in the Question Bank and My Revision. Saving assessment neither creates a response nor changes completion or evaluated accuracy. Migration `0120` adds the owned assessment table and is registered for the retained D1 release workflow.

## Verification and screenshots

Focused SQL and regression checks covered all question formats, delayed publication, partial versus complete versions, official provenance, PDF page pinning, cross-owner denial, strict lock, outdated targeted solutions, private upload association, revision request replay and separate analytics. SQL foreign-key checking passed. The Chromium fixtures used the actual player and solution components with a synthetic endpoint, mock Note editor and fixture data. They cover responsive layout and interactions, not production sign-in, Notes storage or real R2 bytes.

- [Desktop solution](solution-evidence/desktop-light-solution.png)
- [Desktop comparison](solution-evidence/desktop-light-comparison.png)
- [Mobile solution and assessment](solution-evidence/mobile-dark-solution-and-assessment.png)
- [Mobile unavailable state](solution-evidence/mobile-dark-unavailable.png)

The visual review checked the source badge, working tables and formula, final-answer card, two independent comparison panels, optional rating controls and unavailable state against visuals 2.04-A to 2.04-D. The app uses standard theme tokens and mobile stacking. Signed-in two-account verification is tracked under REL-010 in the [central checklist](../release/PRE-RELEASE-CHECKLIST.md).

The Question Bank now shows how many matching questions are eligible to start. When the target attempt blocks all matches, students can explicitly start Independent Practice from the same form. An owner-scoped link opens the most recent active saved session even when a previous redirect did not reach the player.
