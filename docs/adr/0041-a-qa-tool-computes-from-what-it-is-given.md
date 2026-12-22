# 0041 — A QA tool computes from what it is given, and refuses a call that does not give it

**Status**: Accepted
**Date**: 2026-12-21

## Context

M6 owes the 38 tool names the presets once held, and since 0.4.5 a crew's agents call what resolves (ADR 0040). The roadmap
orders the 36 unwritten ones in batches, and the first is eight tools that need only arithmetic on their arguments: risk
scoring, release readiness, defect risk, quality trends, traceability, flaky tests, test ordering and a results summary.

The former code is the only record of what each name meant, and much of it computed nothing. Its readiness check returned
82.5 whatever it was given. Its risk scorer and trend tool made up sample data when they were given none. Its defect
"prediction" was a set of thresholds it called a random-forest ensemble. Its traceability matched requirements to tests by
substring, and its flake detector called a test that failed every run flaky. Ported, each would answer a model with numbers
that look measured and are not.

A model writes a tool's arguments, and a model reads its answer. So the arguments are untrusted and often wrong, and the
answer is read as fact.

## Decision

**A tool computes from its call's arguments, or measures its target, and nothing else.** Missing input is an error that names
it, never a default sample. Each tool's description says what it computes, and a name the former code overclaimed is mapped
to a tool named for what it does: `DefectPredictionTool` resolves to `defect_risk`, a weighted heuristic that ranks the
components it is given against each other and predicts no number of defects.

**The batch's eight, each designed for agnostic** (`src/tools/arith.cyr`):

| Ledger name | Engine name | What it computes |
|---|---|---|
| `RiskScoringTool` | `risk_scoring` | The weighted mean of the ratings an item is given, from 0 to 1, with a level and the dimension that adds the most |
| `ReleaseReadinessTool` | `release_readiness` | Each measured value against its min and max; a failed blocking criterion blocks, a failed other one warns |
| `DefectPredictionTool` | `defect_risk` | Each factor scaled to the largest among the components, coverage as the share untested, weighted |
| `QualityTrendAnalysisTool` | `quality_trend` | A least-squares line through each series: change over the span against a tolerance, and r² |
| `TestTraceabilityTool` | `test_traceability` | Requirements to tests to defects by the links given, never by matching text |
| `FlakyTestDetectionTool` | `flaky_tests` | Flaky when a test passed and failed on one revision, or flipped more than once; a test that always fails is failing |
| `TestExecutionOptimizerTool` | `test_order` | Changed components first, then chance of failing per second, and the expected time to the first failure of both orders |
| `DataOrganizationReportingTool` | `results_summary` | Results and findings counted by category and severity |

**A model wrote the arguments, so every list and string is capped, and the first thing wrong is answered by its path:**
`items[3].ratings: 'schedule' must be a number from 0 to 1`. A model reads that and mends its call. A text quoted back is cut
at 64 bytes, with each byte that is not printable ASCII as `?`. A factor or a dimension given for some entries and not
others is refused, as the entries cannot be compared on it.

**Everything a call builds is in its allocator,** `agnosai_tool_input_alloc`, the tool loop's arena for the call. A call,
answered or refused, leaves nothing on the global heap.

**An answer fits one result.** The loop cuts a result at 32 KiB, so a list is answered worst first and shown to 50 entries,
with how many were left out. A score is rounded to 3 decimals, a half away from zero, and a measured value of any size to 6
significant digits.

**The names go back on the agents that held them at 0.4.4,** in their order there, and the ledger moves from 2 of 38 to 10.

## Consequences

- **Positive** — A model's numbers about risk, readiness, trends and flakiness come from a computation a reader can redo by
  hand, and the suite pins each answer worked out that way. Two of the eight, traceability and flakiness, answer questions the
  former code answered wrongly.
- **Positive** — A malformed call is answered with what to fix, so a model can retry rather than invent.
- **Negative** — A call must carry its data. A model with only prose to go on gets a refusal where the former code gave it a
  sample. That is the point, and it costs a turn.
- **Negative** — `test_order` puts tests touching a change first even when their history says they rarely fail, so its own
  expected time can be longer than the given order's. The answer gives both, and the description says why.
- **Neutral** — The levels (critical from 0.8, high from 0.6, medium from 0.4) and `defect_risk`'s default weights are
  conventions, stated in each description, and a caller can give its own weights.

## Alternatives considered

- **Port the former classes.** They would answer with constants and samples, read as measurements.
- **Default a missing input to something plausible.** A plausible default is a made-up measurement with a better alibi.
- **Match traceability links by text.** A test named "login page" would cover a requirement about the login API. The caller
  has the links; it gives them.
- **Call a test flaky by its failure rate.** A test that always fails would be flaky, and a regression would be noise.
- **One tool per batch behind eight names.** The names' intents differ, and a model chooses a tool by its description.
