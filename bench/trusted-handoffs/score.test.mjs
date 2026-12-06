import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { score } from "./score.mjs";

const fixture = JSON.parse(
  readFileSync(new URL("./synthetic-input.json", import.meta.url)),
);

test("joins original captures to the first human review through the exact cutoff", () => {
  const { clearance } = score(fixture);
  assert.equal(clearance.captured, 6);
  assert.equal(clearance.eligible, 3);
  assert.equal(clearance.clearedWithinSevenDays, 2);
  assert.equal(clearance.rate, 2 / 3);
  assert.equal(clearance.late, 1);
  assert.equal(clearance.youngerPending, 2);
  assert.equal(clearance.youngerReviewed, 1);
  assert.equal(clearance.eligiblePending, 0);
  assert.ok(Math.abs(clearance.firstReviewHoursMean - 132) < 1e-8);
  assert.equal(clearance.firstReviewActions["entry.reject"], 1);
  assert.equal(clearance.firstReviewActions["entry.revise"], 2);
  assert.equal(clearance.firstReviewActions["entry.approve"], 1);
});

test("reports both arms with denominators and all human time", () => {
  const { arms, comparablePairs, decision } = score(fixture);
  assert.equal(comparablePairs, 1);
  assert.deepEqual(arms.usual.sourceCitation, {
    count: 0,
    observed: 1,
    rate: 0,
  });
  assert.deepEqual(arms["sky-brain"].followedDecision, {
    count: 1,
    observed: 1,
    rate: 1,
  });
  assert.deepEqual(arms.usual.reexplained, { count: 1, observed: 1, rate: 1 });
  assert.deepEqual(arms.usual.time, {
    observed: 1,
    explaining: 6,
    correcting: 5,
    reviewing: 0,
    total: 11,
    perHandoff: 11,
  });
  assert.equal(arms["sky-brain"].time.perHandoff, 3);
  assert.equal(decision, "review-clearance");
});

test("excludes incomplete time and differently matched observations from comparison", () => {
  const input = structuredClone(fixture);
  input.handoffs[0].correctingMinutes = null;
  input.handoffs[0].repeatedMistake = null;
  delete input.handoffs[0].sourceCitation;
  let report = score(input);
  assert.equal(report.arms.usual.repeatedMistake.observed, 0);
  assert.equal(report.arms.usual.sourceCitation.rate, null);
  assert.equal(report.arms.usual.time.perHandoff, null);
  assert.equal(report.decision, "extend");
  input.handoffs[1].difficulty = "high";
  report = score(input);
  assert.equal(report.comparablePairs, 0);
  assert.equal(report.arms.usual.logged, 1);
});

test("reports empty arms and a final clearance update", () => {
  const input = { ...fixture, handoffs: [], captures: [], reviews: [] };
  const { arms, clearance, decision } = score(input);
  assert.equal(arms.usual.logged, 0);
  assert.equal(arms["sky-brain"].followedDecision.rate, null);
  assert.equal(clearance.rate, null);
  assert.equal(decision, "extend");
  const final = score({ ...fixture, asOf: "2026-01-22T00:00:00Z" });
  assert.equal(final.clearance.captured, 6);
  assert.equal(final.clearance.eligible, 6);
  assert.equal(final.clearance.youngerPending, 0);
});

test("publishes day-14 expansion only when clearance, time and mistakes pass", () => {
  const input = structuredClone(fixture);
  input.reviews.find(
    (row) => row.entry === "b" && row.trust === "approved",
  ).at = "2026-01-09T00:00:00Z";
  assert.equal(score(input).decision, "expand");
  input.handoffs[1].repeatedMistake = true;
  input.handoffs[1].reviewingMinutes = 15;
  assert.deepEqual(score(input).nextActions, [
    "inspect-handoffs",
    "review-time",
  ]);
});
