import { test } from "node:test";
import assert from "node:assert/strict";
import { reminders } from "../shared/reminders.ts";

const first = "2026-01-05";
const keys = (d: string, sent: string[] = []) =>
  reminders(new Date(d + "T12:00:00"), new Set(sent), first).map((r) => r.key + ":" + r.level);
test("month-end report is due from 3 days before the last day", () => {
  assert.ok(!keys("2026-03-20").some((k) => k.startsWith("month:2026-03")));
  assert.ok(keys("2026-03-28").includes("month:2026-03:soon"));
  assert.ok(keys("2026-04-02").includes("month:2026-03:overdue"));
});
test("yearly summary reminds from 1 December until 20 January", () => {
  assert.ok(keys("2026-11-30").every((k) => !k.startsWith("year:2026")));
  assert.ok(keys("2026-12-01").includes("year:2026:upcoming"));
  assert.ok(keys("2027-01-15").includes("year:2026:soon"));
  assert.ok(keys("2027-01-21").includes("year:2026:overdue"));
});
test("sent reports stop reminding", () => {
  assert.ok(!keys("2027-01-21", ["year:2026"]).some((k) => k.startsWith("year:2026")));
});
test("no reminders before anything is recorded, nor for periods before the first entry", () => {
  assert.deepEqual(reminders(new Date("2027-01-21T12:00:00"), new Set(), null), []);
  assert.ok(!keys("2026-02-02").some((k) => k.startsWith("month:2025")));
  const early = reminders(new Date("2026-02-02T12:00:00"), new Set(), "2026-02-01");
  assert.ok(!early.some((r) => r.key === "month:2026-01"));
});
