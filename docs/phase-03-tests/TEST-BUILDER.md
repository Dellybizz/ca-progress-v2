# Phase 3.02 — Examination Paper Selection

## Workflow

Open **Practice → Tests & Mocks → Create Test**. Choose the academic target, scope, source filters, question count, marks, duration and answering mode. The builder searches reviewed applicable central-bank revisions. It checks exact marks in half-mark units, avoids duplicate masters and verified variant families, and verifies coverage for explicitly selected chapters. Narrow broad candidate sets when the bounded search cannot safely establish a result.

The server rechecks selection before freezing the paper. An atomic D1 batch writes the existing immutable template, test and item pins. The snapshot includes question and answer revisions, occurrence IDs when present, order, marks and answering rules. Preparing a paper creates no attempt. The signed-in owner reads the instructions and submits acknowledgement to the existing Test Centre API. That request starts the server deadline and allows one attempt per prepared paper.

| Mode | Permitted evaluation |
| --- | --- |
| Digital | Objective scoring for supported single-part MCQs with one verified key and two to six options. |
| Physical with upload | Private answer-sheet submission. The intended method is reviewed rubric. Professional grading of these prepared papers remains unavailable. |
| Physical with self-assessment | Per-question marks recorded by the student after submission, limited by the pinned question marks and tracked separately from objective scores. |

All three modes currently require verified pinned answer material because the shared frozen-paper tables enforce it. The builder doesn't approximate missing answers or marks. Custom paper assembly excludes questions with internal choices until the custom selector can represent their scoring. Original physical mode keeps choices from the reviewed paper and uses original instructions, original numbers, pinned order and the original duration. A paper is unavailable for timed preparation when its frozen original sequence cannot be verified or repeats a master the current answer sheet cannot distinguish. Original digital choice enforcement remains open.

The PYQ and RTP/MTP views list authorized reviewed frozen originals with source and instructions. The source file must match the paper's original attempt and provenance. No fixtures are written to the published catalogue. The existing exam client receives only question content; answer pins and correct keys remain on the server. There is no new migration. The existing Test Centre API accepts an acknowledgement on prepared starts and exposes a separate owner-checked self-mark command after submission. Historical attempt paths retain their existing behavior.

## Verification

Focused regression tests cover exact marks and count, chapter coverage, duplicate-family exclusion, applicability and verified pin selection, immutable item and duration protections, zero attempts at freeze, strict answer access and legacy timing and records. Desktop and mobile screenshots use rendered application components with synthetic data. The fixtures cover the configuration layout, original-paper cards and the acknowledgement button's keyboard-accessible state. Compare desktop configuration, mobile papers and mobile instructions with references 3.02-A through 3.02-C.

Production deployment of 3.02 and signed-in end-to-end verification remain open. See REL-016 in the [release checklist](../release/PRE-RELEASE-CHECKLIST.md).
