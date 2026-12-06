import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const day = 24 * 60 * 60 * 1_000_000;
const arms = ["usual", "sky-brain"];
const reviewActions = ["entry.approve", "entry.reject", "entry.revise"];
const timeFields = ["explaining", "correcting", "reviewing"];

function instant(value) {
  const ms = Date.parse(value);
  if (
    typeof value !== "string" ||
    !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !Number.isFinite(ms)
  ) {
    throw new Error("Expected an ISO timestamp with a timezone");
  }
  const remainder = /\.\d{3}(\d{1,3})/.exec(value)?.[1] ?? "";
  return ms * 1000 + Number(remainder.padEnd(3, "0"));
}

const ratio = (count, observed) => (observed ? count / observed : null);
const text = (value) => typeof value === "string" && value.trim().length > 0;
const key = ({ workspace, entry }) => JSON.stringify([workspace, entry]);

function clearanceFor(captures, reviews, start, asOf, end) {
  const firstCapture = new Map();
  for (const capture of captures) {
    const id = key(capture);
    const at = instant(capture.at);
    if (at < (firstCapture.get(id) ?? Infinity)) firstCapture.set(id, at);
  }
  const firstReview = new Map();
  for (const review of reviews) {
    if (
      !review.actor?.startsWith("human:") ||
      !reviewActions.includes(review.action)
    )
      continue;
    if (review.action === "entry.revise" && review.trust !== "approved")
      continue;
    const id = key(review);
    const at = instant(review.at);
    const created = firstCapture.get(id);
    const previous = firstReview.get(id);
    if (created === undefined || at < created || at > asOf) continue;
    if (
      !previous ||
      at < previous.at ||
      (at === previous.at && review.action < previous.action)
    ) {
      firstReview.set(id, { at, action: review.action });
    }
  }
  const result = {
    captured: 0,
    eligible: 0,
    clearedWithinSevenDays: 0,
    late: 0,
    eligiblePending: 0,
    youngerPending: 0,
    youngerReviewed: 0,
    firstReviewActions: Object.fromEntries(
      reviewActions.map((action) => [action, 0]),
    ),
  };
  let totalHours = 0;
  let reviewed = 0;
  for (const [id, at] of firstCapture) {
    if (at < start || at >= end || at > asOf) continue;
    result.captured++;
    const review = firstReview.get(id);
    if (review) {
      result.firstReviewActions[review.action]++;
      totalHours += (review.at - at) / (day / 24);
      reviewed++;
    }
    const cutoff = at + 7 * day;
    if (asOf < cutoff) {
      if (review) result.youngerReviewed++;
      else result.youngerPending++;
      continue;
    }
    result.eligible++;
    if (!review) result.eligiblePending++;
    else if (review.at <= cutoff) result.clearedWithinSevenDays++;
    else result.late++;
  }
  return {
    ...result,
    rate: ratio(result.clearedWithinSevenDays, result.eligible),
    firstReviewHoursMean: ratio(totalHours, reviewed),
  };
}

function comparable(handoffs) {
  const pairs = new Map();
  for (const row of handoffs) {
    if (!arms.includes(row.arm) || !text(row.pair))
      throw new Error("Each handoff needs a pair and a valid arm");
    const pair = pairs.get(row.pair) ?? {};
    if (pair[row.arm])
      throw new Error("A pair can only have one observation per arm");
    pair[row.arm] = row;
    pairs.set(row.pair, pair);
  }
  return [...pairs.values()].filter(
    ({ usual, "sky-brain": sky }) =>
      usual &&
      sky &&
      ["project", "model", "difficulty"].every(
        (field) => text(usual[field]) && usual[field] === sky[field],
      ) &&
      [usual, sky].every(
        (row) => text(row.intendedDecision) && text(row.intendedReason),
      ),
  );
}

function metric(rows, read) {
  const observed = rows.map(read).filter((value) => typeof value === "boolean");
  const count = observed.filter(Boolean).length;
  return {
    count,
    observed: observed.length,
    rate: ratio(count, observed.length),
  };
}

function hasTime(row) {
  return timeFields.every((bucket) => {
    const minutes = row[bucket + "Minutes"];
    return Number.isFinite(minutes) && minutes >= 0;
  });
}

function timing(rows) {
  const measured = rows.filter(hasTime);
  const buckets = Object.fromEntries(
    timeFields.map((bucket) => [
      bucket,
      measured.reduce((sum, row) => sum + row[bucket + "Minutes"], 0),
    ]),
  );
  const total = buckets.explaining + buckets.correcting + buckets.reviewing;
  return {
    observed: measured.length,
    ...buckets,
    total,
    perHandoff: ratio(total, measured.length),
  };
}

function armResults(rows, logged) {
  return {
    logged,
    comparable: rows.length,
    followedDecision: metric(rows, (row) => row.followedDecision),
    sourceCitation: metric(rows, (row) =>
      row.sourceCitation === null
        ? false
        : text(row.sourceCitation) || undefined,
    ),
    repeatedMistake: metric(rows, (row) => row.repeatedMistake),
    reexplained: metric(rows, (row) => row.reexplained),
    time: timing(rows),
  };
}

function decide(complete, minimumPairs, clearance) {
  const usual = armResults(
    complete.map((pair) => pair.usual),
    complete.length,
  );
  const sky = armResults(
    complete.map((pair) => pair["sky-brain"]),
    complete.length,
  );
  if (complete.length < minimumPairs || clearance.rate === null)
    return ["extend"];
  const next = [];
  if (sky.repeatedMistake.rate >= usual.repeatedMistake.rate) {
    next.push("inspect-handoffs");
  }
  if (sky.time.perHandoff >= usual.time.perHandoff) next.push("review-time");
  if (clearance.rate < 0.7) next.push("review-clearance");
  if (next.length === 0) next.push("expand");
  if (
    sky.followedDecision.count < sky.followedDecision.observed &&
    !next.includes("inspect-handoffs")
  )
    next.push("inspect-handoffs");
  return next;
}

export function score({
  start,
  asOf,
  minimumPairs,
  handoffs,
  captures,
  reviews,
}) {
  const started = instant(start);
  const observed = instant(asOf);
  if (
    observed < started ||
    !Number.isInteger(minimumPairs) ||
    minimumPairs < 1
  ) {
    throw new Error(
      "Set a valid observation window and a positive, pre-registered minimumPairs",
    );
  }
  const end = started + 14 * day;
  const pairs = comparable(handoffs);
  const complete = pairs.filter((pair) =>
    arms.every(
      (arm) =>
        typeof pair[arm].repeatedMistake === "boolean" && hasTime(pair[arm]),
    ),
  );
  const clearance = clearanceFor(captures, reviews, started, observed, end);
  const nextActions = decide(complete, minimumPairs, clearance);
  return {
    start,
    asOf,
    captureEndExclusive: new Date(end / 1000).toISOString(),
    minimumPairs,
    comparablePairs: pairs.length,
    completeDecisionPairs: complete.length,
    arms: Object.fromEntries(
      arms.map((arm) => [
        arm,
        armResults(
          pairs.map((pair) => pair[arm]),
          handoffs.filter((row) => row.arm === arm).length,
        ),
      ]),
    ),
    clearance,
    decision: nextActions[0],
    nextActions,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.length !== 3) {
    throw new Error("Usage: node bench/trusted-handoffs/score.mjs INPUT.json");
  }
  console.log(
    JSON.stringify(
      score(JSON.parse(readFileSync(process.argv[2], "utf8"))),
      null,
      2,
    ),
  );
}
