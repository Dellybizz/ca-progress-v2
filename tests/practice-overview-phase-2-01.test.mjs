import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { practiceStreak } from "../lib/academic/student-data/analytics.mjs";

test("practice streak uses local submission days and ignores test days and opens", () => {
  const event = (at, mode = "practice", kind = "submission") => ({ occurred_ms: Date.parse(at), mode, kind });
  const now = Date.parse("2026-12-02T20:00:00Z");
  const events = [
    event("2026-12-02T15:00:00Z"), event("2026-12-02T15:40:00Z"),
    event("2026-12-01T18:30:00Z"), event("2026-12-01T18:20:00Z", "test"),
    event("2026-12-01T10:00:00Z", "practice", "practice_started"),
  ];
  assert.equal(practiceStreak(events, now, "Asia/Kolkata"), 1);
  assert.equal(practiceStreak([...events, event("2026-12-01T11:30:00Z")], now, "Asia/Kolkata"), 2);
  assert.equal(practiceStreak([], now, "Asia/Kolkata"), 0);
  assert.equal(practiceStreak(events, now, "invalid"), null);
});

test("workspace exposes all destinations while keeping both existing Test entry points", async () => {
  const destinations = await readFile(new URL("../components/practice/destinations.ts", import.meta.url), "utf8");
  for (const slug of ["question-bank", "smart", "tests", "revision", "notes", "bookmarks", "history"]) {
    assert.ok(destinations.includes(`slug: "${slug}"`));
  }
  const section = await readFile(new URL("../app/(student)/practice/[section]/page.tsx", import.meta.url), "utf8");
  assert.match(section, /<TestCentre /);
  const centre = await readFile(new URL("../components/practice/test-centre.tsx", import.meta.url), "utf8");
  assert.match(centre, /"\/tests","Open private test archive"/);
  assert.match(centre, /href="\/tests\/centre"/);
  assert.match(section, /<PracticeNotes /);
  const workspace = await readFile(new URL("../components/practice/personal-workspace.tsx", import.meta.url), "utf8");
  assert.match(workspace, /href=.*\/notes\//);
});
