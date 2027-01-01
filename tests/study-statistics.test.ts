import test from "node:test";
import assert from "node:assert/strict";
import { buildStudyFacts } from "../src/lib/studyFacts";

test("study facts use Task titles and keep task and session counts distinct", () => {
  const completedAt = new Date("2026-12-31T04:00:00Z");
  const result = buildStudyFacts(
    [{ id: "task-1", title: "Luyện con trỏ", subject: "C++", topic: "Con trỏ", status: "DONE", completedAt }],
    [{ id: "session-1", taskId: "task-1", startedAt: new Date("2026-12-31T03:00:00Z"), endedAt: new Date("2026-12-31T03:25:00Z"), task: { id: "task-1", title: "Luyện con trỏ", subject: "C++", topic: "Con trỏ" } }],
    "all",
    new Date("2026-12-31T05:00:00Z"),
  );
  assert.equal(result.completedTaskCount, 1);
  assert.equal(result.sessionCount, 1);
  assert.equal(result.totalMinutes, 25);
  assert.equal(result.sessions[0].taskTitle, "Luyện con trỏ");
  assert.equal(result.subjects[0].subject, "C++");
});

test("orphaned session uses an explicit unassigned label", () => {
  const result = buildStudyFacts([], [{ id: "session-1", taskId: null, startedAt: new Date("2026-12-31T03:00:00Z"), endedAt: new Date("2026-12-31T03:10:00Z"), task: null }], "all", new Date("2026-12-31T05:00:00Z"));
  assert.equal(result.sessions[0].taskTitle, "Phiên không gắn nhiệm vụ");
  assert.equal(result.subjects[0].subject, "CHƯA PHÂN MÔN");
});
