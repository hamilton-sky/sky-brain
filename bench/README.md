# Benchmark (build plan step 0)

The numbers every later step reports against. Step 0 of
[BUILD-PLAN.md](../docs/vision/BUILD-PLAN.md) asks for plain word search to have baseline numbers
before any memory work starts.

## What is here

- `questions.jsonl`: 50 questions with known answers, taken from sky-brain's own history
  (DECISIONS.md, PLAN.md, CONNECT.md, ROADMAP.md, CLAUDE.md, BUILD-PLAN.md, MEMORY-SCHEMA.md,
  HUMAN-MEMORY.md). Each has a `type` (`why`, `what` or `status`), a short `answer`, and one or
  more `gold` sources: a file and a heading. A returned section counts as a hit when its file
  matches and its heading path contains the gold heading.
- `run.mjs`: the runner. It cuts every markdown file in `README.md`, `CLAUDE.md`, `docs/` and
  `plans/` into sections by heading (#, ##, ###; long sections are split at 1,500 characters),
  loads them into PGlite with an English `tsvector` (heading weight A, text weight B) and asks
  each question.
- `results/`: one JSON file per run, with the score of every question.

```
pnpm bench                        # run, print the table, write results/<label>.json
node bench/run.mjs --label foo    # name the results file
node bench/run.mjs --show q07     # top 5 sections for one question, gold marked *
```

No model is called and nothing touches the live database.

## Baseline: plain keyword search (23 Nov 2026)

Corpus: 75 files, 1,248 sections. Two modes of plain Postgres full-text search:

- `and`: every word of the question must match (`websearch_to_tsquery`).
- `or`: any word may match, ranked by `ts_rank_cd`.

| Mode | Recall@1 | Recall@3 | Recall@5 | Recall@10 | MRR | No result | p50 latency |
|---|---|---|---|---|---|---|---|
| and | 0.22 | 0.30 | 0.34 | 0.38 | 0.272 | 24 of 50 | 3 ms |
| or | 0.38 | 0.54 | 0.66 | 0.78 | 0.495 | 0 of 50 | 10 ms |

By type, Recall@5 with `or`: why 0.74 (19 questions), what 0.62 (29), status 0.50 (2).

What this says: the gold section is in the top 5 for two questions in three, but first for only
about one in three. About 1 question in 5 is missed entirely. Natural questions rarely share all
their words with the answer, so `and` finds nothing for half of them. The misses cluster on the
newest design (memory layers, vectors, sharing), where the 23 Nov review reports repeat the same
words as the schema and crowd it out.

## Hybrid search (step 4, D47): 26 Nov 2026

`node bench/run.mjs --embed local` (or `--embed voyage` with `EMBEDDINGS_API_KEY`) adds two
modes: `vector`, the nearest sections by cosine distance, and `hybrid`, RRF (k = 60) over `or`
and `vector` with 50 candidates each, as the server does. A section's heading path and text stand
in for an entry's title and summary. Vectors are cached in `bench/.cache`.

No provider key was available to the build, so this run used a small local stand-in:
multilingual-e5-small (384 dimensions, quantized ONNX), a weaker model than the production
default (Voyage `voyage-4-lite`, 1024). The corpus has grown since the baseline (93 files,
1,455 sections), so `or` is lower than on 23 Nov; all four rows are the same corpus.

| Mode | Recall@1 | Recall@3 | Recall@5 | Recall@10 | MRR | No result |
|---|---|---|---|---|---|---|
| and | 0.22 | 0.30 | 0.34 | 0.38 | 0.268 | 24 of 50 |
| or | 0.34 | 0.52 | 0.62 | 0.78 | 0.466 | 0 of 50 |
| vector | 0.32 | 0.48 | 0.60 | 0.72 | 0.432 | 0 of 50 |
| **hybrid** | **0.34** | **0.66** | **0.74** | **0.86** | **0.527** | 0 of 50 |

Hybrid beats words alone at every cut-off past the first: six more questions in the top 5,
four more in the top 10. Neither list alone does: vectors and words miss different questions.
Recall@1 does not move, which is the next thing to work on (step 5's signals, or a reranker).
Latency: the database part of a hybrid query is about 20 ms here (p50 over 50 questions); the
query's embedding adds one provider call, about 100 to 300 ms over the network.

To do: run it again with the production model once the key is set, and grow the questions.

## Limits, on purpose

- **Retrieval only.** This measures whether the right section is found, not whether an agent
  answers correctly. The answer-quality runs (task success, decisions kept, tokens) need the
  agent loop from step 2 and come at the step 3 measure gate.
- **50 questions, not 100 or 300.** Enough to set a baseline; too few to show a small gain from
  one signal. Grow to at least 300 before step 5 (R4-18 in the schema review).
- **Our own history.** The questions come from documents the team wrote, so they risk teaching
  to the test. Add questions from Pathly (an unseen project) before the measure gate.
- **Gold labels are strict.** Six questions also accept a second section found to hold the same
  answer (a review report). Other correct sections may still count as misses.

## Next

Step 1's `search` tool runs the same questions over entries in the brain, and reports its
numbers next to this table.

## Trusted handoffs pilot

The [trial plan](../docs/MEASURE-STEP2.md) gives the enrollment, review and day-14/day-21
decision procedure. Run the scorer with Node 22. Use the synthetic fixture to see the aggregate
format or fill a private copy of the empty template for actual measurements.

```sh
node --test bench/trusted-handoffs/score.test.mjs
node bench/trusted-handoffs/score.mjs bench/trusted-handoffs/synthetic-input.json
node bench/trusted-handoffs/score.mjs /path/to/private/input.json
```

Set `start` and `asOf` to ISO timestamps with an explicit timezone. Set `minimumPairs` to
the minimum complete pairs agreed before collection. Each `handoffs` record has:

- `pair`, `arm` (`usual` or `sky-brain`), `project`, `model`, `difficulty`,
  `intendedDecision` and `intendedReason`. Use one record per arm in a pair.
- `sourceCitation` contains the verified source reference, or null if no valid citation was
  supplied. Omit the field if unobserved.
- `followedDecision`, `repeatedMistake` and `reexplained` are true or false when observed.
- `explainingMinutes`, `correctingMinutes` and `reviewingMinutes` include the time a person
  spent. Use null or omit an unmeasured field. Zero is a measurement.

Populate `captures` and `reviews` from the private audit export. Supply a read-only connection
through the usual psql environment or connection service. Use the same `start` and `asOf`
timestamps as the input file.

```sh
psql -XqAt -v ON_ERROR_STOP=1 -v workspace_id="$PILOT_WORKSPACE_ID" \
  -v trial_start="$PILOT_START" -v as_of="$PILOT_AS_OF" \
  -f bench/trusted-handoffs/review-events.sql > /path/to/private/events.json
```

Use scorer JSON as the aggregate format. It includes the logged and comparable counts for
each arm, observed denominators and rates for each outcome, all three time totals and combined
minutes per measured comparable handoff. Each time total uses rows with all three readings.
The expansion decision compares pairs with complete time and repeated-mistake observations
in both arms. Add the run date, release revision, client versions, and a short account of
exclusions or protocol deviations when publishing the observed aggregate in `bench/results/`.
