# agnostic — Roadmap

> **This file is forward-facing only**: open and planned work through v1.0, in dependency order.
> What shipped is in [`CHANGELOG.md`](../../CHANGELOG.md), one entry per release; why is in
> [`../adr/`](../adr/); live figures are in [`state.md`](state.md); orientation for picking the
> port up is in [`handoff.md`](handoff.md). When an item ships, delete it here — do not turn it
> into a changelog entry. Settled questions are kept, compactly, under
> [Settled decisions](#settled-decisions) so they are not re-asked.

## Shape of the port

**Agnostic 1.0.0 is roughly a third of the Python tree.** AgnosAI owns the entire *engine* tier —
crews, tasks, agents, DAG/priority scheduling, agent scoring, LLM routing through hoosh, the tool
registry with four sandbox tiers, fleet coordination, multi-tenant budgets, approvals, the audit
chain, durable state, SSE, Prometheus and OTLP telemetry, RL learning, definition
versioning/packaging, the crew assembler and the preset library.

What remains is the **product** tier: the HTTP and MCP surfaces consumers bind to, the QA domain
tools, identity and tenancy, persistence and reporting, and the GUI. Sequencing follows
the release plan below, not the Python tree's layout. What has and has not been ported, area by
area, is in the [parity review](research/2026-11-05-python-port-parity.md).

agnostic is the project, written in Cyrius. `python-port/` is its former code: a **reference, not a
specification**.
[`../../ORACLE-AUDIT.md`](../../ORACLE-AUDIT.md) records 86 verified defects in it; several of its
paths are wrong, and reproducing them faithfully would reproduce the bugs. Check that document
before porting any behaviour.

## Release plan

Which release line takes which item. The items themselves, with their evidence, are in the
sections below; this one only sequences them. One minor line per theme, with patch releases inside a
line as each piece lands. Decided 2026-11-05: this replaces "one release", though 1.0.0 is still the
release that completes M6–M9 (see *Release shape*).

agnostic's lines lean on agnosai's: its 2.4.x carries the approvals and budgets, 2.5.x the durable crew
log, and 2.6.x MCP 2026-07-28 and A2A v1.0.x.

### 0.4.x — the QA tool surface and the crew body (M6)

The tool loop is on and a crew's agents call what resolves
([ADR 0040](../adr/0040-a-crews-agents-call-what-resolves.md)). M6 says "preset-declared intent", and a
preset declares only a class name and a `focus`, so each tool is designed for agnostic as it is written.

- [ ] **M6**: every one of the 38 names resolved, written or struck, with a miss an error. A name goes back in
  its presets when its tool is written. **The order, tool by tool, is under [M6](#m6--qa-tool-surface).** The first
  batch shipped at 0.4.6 (ADR 0041); the second, compliance, is next, one patch release a batch.
- [ ] **The reviewer preset.** agnosai 2.4.2 hands a `dag` task each of its dependencies' answers (the first half of
  its F9), so this waits on nothing: the preset, its review task's `output_schema` verdict, and its docs.
- [ ] **Approvals** (agnosai F3, 2.4.0). A task's `risk: high` waits for a reviewer, so since 0.4.6 agnostic keeps it
  and does not forward it, named in `unforwarded`. Forwarding it needs a decision a person can take: a route that lists
  a tenant's pending tasks and one that decides (`agnosai_approval_gate_pending_tasks_a`,
  `agnosai_approval_submit_decision`), a permission for it, `awaiting_approval` as a crew and a task status, and each
  decision on the audit trail. F3's harness rule below goes into its ADR. M9's "which crew needs me?" badge reads it.
- [ ] **`hierarchical`** (agnosai F2, 2.4.3). The engine runs it with a manager named by its agent key, and a request has
  no way to name one yet. F2's harness rule goes into its ADR.
- [ ] **An agent's personality** (agnosai 2.7.0, its ADR 043). The scorer measures a profile against a task's
  `personality_trait` or `personality_group`, and agnostic refuses `personality` on an agent. Decide its wire form, then
  forward both.
- [ ] **Fleet routes wait for a fleet** (Settled decisions, 2026-11-06).
- [ ] **Tool upload** (G10). agnosai's confined tiers exist since 2.3.4, so what is left is its form: see
  *Decisions awaiting the user*.
- [ ] **The model picker** (M9), on agnosai's model catalog.

### 0.5.x — MCP, reports and streaming (M7, M8, M9)

agnosai 2.6.0 serves MCP 2026-07-28 and A2A v1.0 (its `agnosai_route_mcp_h_a` and `agnosai_route_a2a_*`), so this line
waits on nothing of agnosai's.

- [ ] **M7**: `/mcp`, `/api/v1/mcp/invoke`, A2A, and the daimon registrar. MCP mirrors agnostic's API and
  carries the 38 QA tools, each run as a job. Details under M7.
- [ ] **The AGNOS clients** (G13): memory, RAG, reasoning, recording, RPC, screen and vector, beside the
  daimon registrar.
- [ ] **The completion webhook** (G3), on agnosai's guarded fetch: how a CI job learns a run ended.
- [ ] **M8**: exports, trends and comparison, read from crew outcomes and rendered on request.
- [ ] **Scheduled reports and delivery** (G6), on M8 and the webhook.
- [ ] **Health alerts** (G8), on the webhook.
- [ ] **M9**: streaming crew events, reports in the shell, and the "which crew needs me?" badge, which
  needs agnostic's approvals (0.4.x, on agnosai F3).
- [ ] **Text search across crews** (G9).
- [ ] **A crew a restart interrupted resumes** (agnosai F4, 2.5.0): its durable crew log and
  `agnosai_orchestrator_recover` turn an `interrupted` crew (ADR 0013) into one that goes on.

### 1.0.0 — the freeze

The v1.0 criteria below, the exported symbols' half of the API freeze, a security audit re-run, and
the removal of `python-port/`.

- [ ] **What the API schema must hold before the freeze:** nested response shapes, per-handler 4xx
  statuses and a machine-readable code for the 422 refusals. A change to one does not show in the
  snapshot diff, so it would get past the freeze. Details under *API schema*.

## Removing `python-port/` — once the release plan is finished and tagged

**Settled 2026-11-05:** every gap and missing item from the
[parity review](research/2026-11-05-python-port-parity.md) is on the release plan above. When 0.2.x to
0.5.x are finished and tagged, `python-port/` comes out in the 1.0.0 line. The review went over all
397 tracked files, 106 routes and 192 environment variables, and what agnostic already answers is
listed there, so it is not on this plan.

Nothing in the repo reads the tree: no script, suite or CI step, and `[embed]` reads
`src/presets/`, whose 18 documents match byte for byte. All of it stays reachable with
`git show <rev>:python-port/...`.

**The removal, in order:**

- [ ] Tag the parent commit, and put that rev in `ORACLE-AUDIT.md`'s header, so its citations resolve.
- [ ] `git rm -r python-port`, and clear its 8 untracked `benchmarks/__pycache__/*.pyc` from disk.
- [ ] Edit `scripts/bench-history.sh:128`, or the mention returns to `BENCHMARKS.md`.
- [ ] Update the prose that names it: `CONTRIBUTING.md`, `ORACLE-AUDIT.md`, `CYRIUS-PORT-BRIEF.md`,
  `SECURITY.md`, `docs/adr/0001…`, `docs/audit/*`, `state.md`, `handoff.md`, this file, and
  `src/routes/health.cyr:12`. All of it is stale prose: none of it breaks anything.

## v1.0 criteria

- [ ] Public API frozen — every exported symbol documented and tested. The HTTP API's half has
      been mechanical since 0.1.13
      ([ADR 0015](../adr/0015-the-http-api-is-described-by-a-generated-schema.md),
      [`docs/api/`](../api/README.md)): [`docs/api/generated/schema.json`](../api/generated/schema.json)
      is the frozen description, held by `tests/api_schema.tcyr` and CI's `gen-api-schema.sh --check`
      on the shipped DCE binary. From 1.0, removing or renaming anything in it needs an ADR and a
      **Breaking** CHANGELOG entry. Still open: the exported Cyrius symbols' half, and what the
      schema leaves out (nested shapes, field types; see "Later").
- [ ] `python-port/` retired — the Cyrius tree has equal or better coverage
      (`first-party-standards.md:53`; *Removing `python-port/`* above). ⚠ The benchmark half of that
      rule cannot be satisfied as written: `ORACLE-AUDIT.md` §4 shows the oracle's published numbers
      are invalid, so parity is assessed on coverage and behaviour, not on its timings.
- [x] Benchmarks captured in `BENCHMARKS.md` with a CSV trail — met at 0.1.16: all 18 benchmarks,
      run on the clean tagged tree (`024be8b`, 2026-10-08), the first full run since 0.1.0's one
      row. Process step 7 keeps it met: each release records its rows before its tag.
- [ ] At least one consumer green against the published API — Agnostic's own, not a
      pre-existing client's contract (see M7)
- [ ] CHANGELOG complete from v0.1.0 onward
- [ ] Security audit pass re-run at the cut. The last is
      [`docs/audit/2026-11-05-audit.md`](../audit/2026-11-05-audit.md), for 0.2.2.
- [ ] Zugot recipe published at the release (`zugot: marketplace/agnostic.cyml`, native since 0.3.0's asset)

## Milestones

M0–M5 are complete (CHANGELOG 0.1.0 and 0.1.1). The decisions they settled are under
[Settled decisions](#settled-decisions).

### M6 — QA tool surface

- The QA tools (**D4**). The 5–8 figure in `first-party-standards.md:625` is a soft guideline for
  typical projects, not a ceiling for platform-scale ones.
- Sandboxing **delegated to kavach** — `first-party-standards.md:76`: *"kavach owns the sandbox,
  not the application."* The oracle hand-rolled an rlimit subprocess; do not repeat it.
- Browser automation via `yantra`; CV pipeline on chitra + ranga + rosnet

**The count is 38, not 28** (corrected 2026-08-21 by extracting the union of every tool name across
the 18 presets). Of the **38 distinct classes**, **36 exist** in the oracle and **2 do not exist at
all** (`ArtifactManagementTool`, `CIPipelineIntegrationTool`, both named by `quality-large.json`).
None of the 36 was ever registered — the oracle's `_REGISTRY` is never populated, so every agent ran
with `tools=[]` (`ORACLE-AUDIT.md` §3.15). The presets' tool lists are a **specification of intent,
not observed behaviour**: port the presets as documents, and treat each tool as a fresh
implementation against its intent, not as a port of working code. A preset declares only a class name
and an agent's `focus`. The rest of that intent is in the Python tool classes, the only copy.

- [ ] **The ledger reaches 0.** `src/engine/tools.cyr` holds the 38 names, pinned by `tests/tools.tcyr`, and
  **10 of 38 resolve** ([`state.md`](state.md), M6). M6 is done when every name resolves, or is struck with its
  reason. Do not close the gap with a case transform, or with a stub that answers nothing (`state.md`, M6).

**The plan: what each of the 28 is, in the order to write them.** Each batch is a patch release. Read the former class
for its intent (`python-port/agents/{analyst,junior,senior,manager,performance,security_compliance}/`), and only for that.

⚠ **Much of the former code computed nothing, so do not port it.** `PerformanceMonitoringTool` and
`ResilienceValidationTool` return constants. `ModelBasedTestingTool` hard-codes one e-commerce state machine whatever it
is given, and `EdgeCaseAnalysisTool` returns the same list for any feature. `RiskScoringTool`, `QualityTrendAnalysisTool` and
`FlakyTestDetectionTool` invent sample data when given none, and `MobileAppTestingTool` answers with `random`. A tool here
computes from its input or measures its target. Missing input is an error, never a sample.

| Batch | Tools | What each one does |
|---|---|---|
| 2. Compliance: one engine, five tables | `GDPRComplianceTool`, `PCIDSSComplianceTool`, `SOC2ComplianceTool`, `ISO27001ComplianceTool`, `HIPAAComplianceTool` | A table of controls for each standard, held against evidence the caller supplies. The answer says it is an assessment of what it was told, and never that a system is compliant |
| 3. Generators, with no model inside | `EdgeCaseAnalysisTool`, `ModelBasedTestingTool`, `SyntheticDataGeneratorTool`, `AutonomousTestDataGeneratorTool` | Boundary values from a field spec; paths through a state machine the caller gives; test data from a schema, from a seed so a run can be repeated. The two data tools may be one tool behind two names |
| 4. Reaching the target | `RegressionTestingTool` (its API steps), `PerformanceProfilingTool`, `PerformanceMonitoringTool`, `ComprehensiveSecurityAssessmentTool` | Each held to the target by the registry's gate, through `agnosai_guarded_fetch*` or sandhi with read limits. Latency per endpoint against a baseline; a low-rate sampler over time; headers, TLS, CORS and disclosure, and it earns "comprehensive" only if it does more than `security_audit` |
| 5. Waits on yantra (D4) | `VisualRegressionTool`, `UXUsabilityTestingTool`, `LocalizationTestingTool`, `SelfHealingTool`, `RegressionTestingTool`'s browser steps | Needs `Page.captureScreenshot`, which yantra 1.0.11 does not have, to be filed with yantra. yantra is on Cyrius 6.7.9 and rosnet on 6.6.2, so each needs a release on the pin's line first. chitra and ranga are on it |
| Asked | The other eleven | Under *Decisions awaiting the user* |

**Writing one, start to finish:**

1. A tool is `agnosai_tool_new(name, description, &schema_fp, &execute_fp, 0)`: agnosai's `docs/guides/adding-tools.md`. Put
   them in `src/tools/`, one file a batch, beside `src/tools/common.cyr`, whose reader names the first thing wrong by its
   path and whose answer builders round and cap; `src/tools/arith.cyr` is the first batch, and ADR 0041 its rules. The
   engine name is snake_case and fits `^[a-zA-Z0-9_-]{1,64}$`, and the description states what it really does.
2. Everything it builds goes in `agnosai_tool_input_alloc(input)`, so a call leaves 0 B on the global heap, and a suite
   holds that. A model wrote the arguments, so cap every list and every string, and refuse the rest with
   `agnosai_tool_output_err_a`. A result is cut at 32 KiB, so answer in summaries with the worst items first.
3. A tool that reaches a URL calls `agnosai_tool_target_refused(input, url)` first. It runs on a task's thread, and reaches
   no store: patra leaves a page slab on every thread that writes (ADR 0040).
4. Register it in `agnostic_qa_catalog_init`, add its row to `agnostic_qa_tools_init` (an entry is a claim that it does the
   job), and put its name back on the agents that held it: `git show 0.4.4:src/presets/quality-<x>.json`. A suite that
   includes `src/engine/tools.cyr` on its own includes the batch's file too (`tests/crew_request.tcyr`).
5. Move the pins: `tests/tools.tcyr` (resolved and unresolved), `tests/presets.tcyr` (the distinct names),
   `tests/crew_body.tcyr` (the numbers on the wire), and this file's and `state.md`'s count.
6. Prove it: answers worked out by hand or by another program, every refusal, the allocation bound, and mutants of each rule
   (`tests/qa_arith.tcyr` is the shape). Give `scripts/fake-gateway.py`'s `ARGS` the tool's arguments for the boot probe's
   real call. Test in a growable arena, as the loop's are. An API change regenerates the schema, and a new response shape
   updates `skills/agnostic/SKILL.md`.

- [ ] **A reviewer preset — the QA shape of the most robust multi-agent pattern.** One task does
  the work, and a dependent review task with a clean context and an `output_schema` verdict
  checks it. This is Cognition's single writer plus reviewer, and Claude's adversarial
  verification. Why it is here: the
  [landscape review](research/2026-10-03-herdr-and-multi-agent-landscape.md) §5 B2.
  - **Expressible since agnosai 2.4.2.** A `dag` task built with its dependencies is given each one's answer, up to
    `AGNOSAI_HANDOFF_MAX_BYTES`, inside `<user_input field="dependency_result">`, as data; a failed dependency's text
    is not passed. That is the first half of agnosai **F9**, whose harness rule (a hand-off is as untrusted as what it
    summarised) its ADR holds. What is left is the preset and its documentation. A task's `output_schema` is
    forwarded since 0.4.0 ([ADR 0031](../adr/0031-output-schema-takes-what-the-engine-checks.md)).
- [ ] **What a crew's target still needs** ([ADR 0029](../adr/0029-the-operator-lists-the-hosts-a-crew-may-test.md)
  has the rest):
  - **A target behind a login** needs a credential that never enters the crew body, the task context or
    the store. Its form is decided with the first tool that needs one.

**Prerequisite:** `yantra` needs `Page.captureScreenshot` on its CDP surface.

### M7 — MCP surface + A2A

- JSON-RPC 2.0 MCP at `/mcp`, on `bote`
- REST tool invocation at `/api/v1/mcp/invoke`
- A2A callback endpoint
- daimon tool registration: an env-gated, default-off registrar that POSTs each QA tool to
  daimon's tool endpoint, the oracle's shape and default
  ([ADR 0002](../adr/0002-daimon-tier-1-deferred.md); daimon Tier 1 itself is deferred)

**Target spec revisions (recorded 2026-10-03; settle in an ADR when M7 starts):**

- [ ] **MCP 2026-07-28, the stateless core.** It has no `initialize` handshake and no
  `Mcp-Session-Id`, and it adds the `Mcp-Method` / `Mcp-Name` routing headers. No session means
  nothing to hold on a pooled worker, which is the constraint ADR 0009 is built on.
- [ ] **The MCP Tasks extension, mapped onto crews.** A tool call that submits a crew returns a
  task handle, and the client polls it. That is the 202-then-poll shape agnostic already has,
  so no new transport is needed.
- [ ] **Do not build on Sampling, Roots or Logging.** All three are deprecated in 2026-07-28,
  with a 12-month removal window.
- [ ] **A2A v1.0.x**, with signed Agent Cards. agnosai's callback POST is still unsent (agnosai
  F8).

**Both MCP shapes stand (D5), on their own merit.** The original justification was preserving
SecureYeoman's live client; that is gone (see below), but the decision is unchanged — JSON-RPC is
the MCP standard for tool clients, and the REST shape is what scripts, the WebGUI and any
non-MCP-aware caller actually want. The full QA tool surface (D4's "28"; 38 distinct names by
M6's count) is settled: the 5–8 figure in `first-party-standards.md:625` is a soft guideline for
typical projects, not a ceiling for platform-scale ones.

**The surface is agnostic's API plus the 38 QA tools** (settled 2026-11-05, see *Settled decisions*).
The ADR comes with the work.

- [ ] **Operations mirror the routes.** An MCP tool calls the same handler as its route, at the same
  permission, and a route that tool clients need gets a tool. Today that is `agnostic_crew_run`,
  `agnostic_crew_status`, `agnostic_crew_list`, `agnostic_crew_cancel`, `agnostic_crew_events`,
  `agnostic_preset_list`, `agnostic_definition_list`, `agnostic_definition_create` and
  `agnostic_health`, and reports join at M8. Names follow the first-party `{project}_{noun}` rule, the
  38 take the same prefix, and each tool has a JSON schema, a happy-path test and an error test.
- [ ] **agnostic owns dispatch, on bote.** `agnosai_route_mcp_a` runs a tool on the request worker with
  no per-tool permission, tenant scope or target check, so it cannot be mounted as it stands.
  `tools/list` shows only what the caller may call.
- [ ] **A QA tool call runs as a job.** It returns a handle the client polls (the MCP Tasks item above)
  and takes the same host list, tenant scope, audit entry and stored outcome as a crew, so reports see
  it. A load test can run for 300 s against 16 default workers, so it cannot run on a request worker.
  The ADR decides how a job fits the ledger, which is built around engine crews, and whether a job
  involves a model. The caller has already named the tool and its inputs, so the leaning is no: the
  result is deterministic and costs no tokens.

**Agnostic stands on its own** (CYRIUS-PORT-BRIEF §7.3). An earlier draft treated SecureYeoman's
live 43-tool client as a *frozen wire contract* this milestone had to preserve, on the assumption SY
reaches the engine through Agnostic. It does not have to: **SY can consume AgnosAI directly**, since
AgnosAI 2.0.2+ ships both a `/mcp` surface and `dist/agnosai.cyr` for in-process linking. Agnostic is
a product in its own right, not a frontend layer in front of the engine. So the API is designed for
**Agnostic's** users — shape, naming and auth chosen on merit rather than back-fitted to an existing
client — and "consumer green comes after the tag" applies normally, because no live consumer is
waiting on this specific surface.

⚠ **Not a licence to break SY gratuitously.** If SY is ever pointed at Agnostic, the answer is a
**compatibility shim** — an additive translation layer over the real API — not a core API bent to
fit an existing client. Keep the seam shim-able: route tables and request decoding stay separable
from handler logic, so an alternate surface can be mounted without touching either. That is cheap
now and expensive to retrofit.

### M8 — Reports

- HTML, CSV, JSON and PDF export; quality trends and comparison reports

**Reports read crew outcomes** (settled 2026-11-05, see *Settled decisions*). A crew is the session, so
there is no separate result model and no route that writes results. What that needs, with the ADR:

- [ ] **A structured result on each task.** A stored outcome holds status, timings, tokens, cost and
  free-text output, and `completed` means the model answered, not that the system under test passed.
  agnostic owns one QA result shape, carried through a task's `output_schema` (0.4.x), so trends work
  across presets. The shape is designed in M8's ADR, for the user's review.
- [ ] **Measured numbers from tools.** A load test's p99 is a measurement and a model saying "all passed"
  is a claim, and a report labels which is which, as the swarm views label SIM and LIVE. A task's
  `tool_calls` holds what its tools measured since 0.4.5 (ADR 0040).
- [ ] **Counts in `agnostic_crew_index`,** beside the crew's `target`, so trends read small rows and do
  not parse every outcome under the store lock. Each `ADD COLUMN` rewrites the table once at mount.
- [ ] **Rendered on request, as HTML, CSV, JSON or PDF.** Outcomes are write-once, so a report can be built
  from one whenever it is asked for. No file is stored, and a report in another tenant answers 404 like
  the crew does.

Until the structured result lands, a report can show only status, time, cost and text.

**PDF is in 1.0, on bayan** (settled 2026-11-05, replacing the 2026-08-20 decision of HTML, CSV and
JSON only).

- [ ] **The PDF form, on `bayan_pdf_*`.** bayan handles accented text and tables, the two things that
  stopped the mneme attempt (probed and rendered 2026-11-05). What it lacks is filed with bayan (see
  *Upstream*). If that has not landed when M8 starts, agnostic does the following:
  - reads `bayan_pdf_doc_error_count` before it writes, because a run the writer refuses disappears
    from a file that reports success;
  - breaks a long token itself, because `bayan_pdf_wrap` lets a URL or a hash run off the page;
  - writes its own flow and table layer;
  - encodes with `PDF_WINANSI_SUBSTITUTE` and says on the first page how many characters were replaced.
    A report is never refused for its text, and its HTML form keeps every character.

**Why not mneme** (2026-08-20, still true):

- "Lift mneme" is not the cheap proven option the brief assumed. It was built and run: a genuine
  PDF 1.4, 21 assertions green. But probed with QA-shaped input it fails on the two things a QA
  report is made of — **UTF-8 becomes mojibake** ("Qualité" → "Qualitˆ'") and **markdown tables
  print as literal `| Test | Status |` pipes** in a proportional font. Tables are the one structure
  the oracle's PDF path actually builds. Fixing that is a rewrite, not a lift.
- Decisive independently: mneme is **AGPL-3.0** and Agnostic is **GPL-3.0-only**, and mneme exposes
  no `[lib]`/`dist/`, so "lift" means copying source. AgnosAI refused mneme for exactly this.
- The oracle's PDF is largely aspirational too: `reportlab` sits in an optional extra, the
  ImportError path writes **HTML into a `.pdf` file**, `_count_pages` is a hardcoded `return 1`,
  and `include_charts` is never read.

⚠ **Audit point 6 (path traversal) stays closed for reports,** because a report rendered on request
builds no filename. Artefact storage (M6's screenshots and the like) would be the first thing to build
one from user-supplied text, so keep `agnostic_key_is_valid` narrow for that reason (Settled decisions,
2026-08-21).

⚠ **What reports add to the store must fit patra's limits.** It shares the one patra handle
(`src/engine/store.cyr`): at most 63 tables, one index each (column 0 auto-indexed when it is
`COL_INT`), per-write fsync by default, and a single writer.

### M9 — WebGUI

The shell at `/ui`, the plugin platform and the views over the real surface (crews, agent
definitions, presets, the audit trail) are built (CHANGELOG 0.1.7–0.1.10; ADRs 0004–0012). Still
owed for 1.0.0:

- [ ] Streaming crew events (M7's transport) — the cursor replaced the window-matching poll at 0.1.9
  (ADR 0009), but it is still a one-second poll. Needs a transport that does not hold a pooled
  worker per watcher.
- [ ] M8's reports, once they exist, as views or downloads from the shell.
- [ ] **"Which crew needs me?"** Once agnostic serves approvals (agnosai F3 shipped in 2.4.0; *Approvals*, 0.4.x), show `awaiting_approval` as a crew
  status and in its events. Roll it up as a badge from task to crew to tenant in Crews and
  Swarm Command, with an approve/reject action behind a permission. This is the HITL surface
  agnostic has none of today. The model is herdr's `blocked` roll-up (landscape review H2).
- [ ] **Pick a model from the gateway's catalog** (recorded 2026-10-09). Two places take a model id as
  free text today: the Library's agent editor (`input('llm_model', …)`,
  `src/webgui/plugins/library/index.html:705`) and Swarm Command's Live tab, one field per role
  (`paneLive`, `src/webgui/plugins/swarm/index.html`, checked against `RE_LIVE_MODEL` at `:2063`). Both say
  that leaving it empty means "the server's default", which today is agnosai's `llama3:70b` or
  whatever agnosai picks from the catalog for the agent's complexity (ADR 030 at agnosai). Offer the ids the catalog lists,
  each with its provider, tier, price and whether it takes tools, through an agnostic route, so the browser never holds the
  gateway's address or `AGNOSTIC_LLM_API_KEY`.
  - The route reads `agnosai_model_catalog_of(client)`, then `agnosai_model_catalog_get` and `agnosai_model_entry_*`. agnosai
    keeps one catalog per gateway, so a client agnostic builds with `agnosai_hoosh_client_new` from the same URL reads
    the same one, with no second fetch to keep current.
  - ⚠ The first read is a GET to the gateway. Make it at mount or off a request worker, so a slow gateway cannot hold a
    worker for a page's dropdown.
  - Keep free text for an id the catalog does not list. With no `AGNOSTIC_LLM_URL` (placeholder mode) the route says
    there is no gateway and the field stays plain. An empty field says what agnosai would pick for that complexity:
    `agnosai_model_for_tier_a`. An agent with tools is chosen for under the tools rule, so the list says which take them.
  - It sits behind a permission (`models:read`, in `src/webgui/permissions.json`), as `presets:read` does. Three places
    take a model: the Library's agent editor, Swarm Command's Live tab and the Crews composer. The route, the permission
    and the read's timing go in an ADR.

## Waiting on agnosai (release agnosai, then re-pin)

Each was filed on agnosai's roadmap, under **F** ("Past parity"), and each has shipped, so each is now an item of the
release plan above: **F2** hierarchical (2.4.3), **F3** approvals and `seq` (2.4.0; a mid-run resync is 2.5.0's
`agnosai_orchestrator_crew_snapshot_a`), **F4** the durable crew log (2.5.0), **F5** budgets and caps (2.4.1, and agnostic's
`AGNOSTIC_MAX_CONCURRENT_CREWS` since 0.4.6), and **F9**'s first half, the hand-off (2.4.2). Nothing agnostic owes waits on
agnosai today but the `_a` team member under *Upstream*.

**What agnostic will hold them to — harness rules, recorded 2026-10-07.** From a comparison with
[turnstone](https://github.com/turnstonelabs/turnstone), a self-hosted, tool-using agent harness,
whose [`PRIMER.md`](https://github.com/turnstonelabs/turnstone/blob/dev/PRIMER.md) states these
rules ("the model proposes; the gate disposes"). Mirrored the same day in agnosai's roadmap, in
its F2, F3, F5 and F9 rows; each goes into the ADR of the item it names.

- **F2 — authority only narrows.** A worker holds at most its manager's tools and budget. A need
  beyond them goes up to a human; neither the manager nor the model can grant it.
- **F3 — a model judge may only tighten.** If approvals gain an LLM judge, it may refuse what the
  rules allow and never allow what they refuse, and it gives its reasons from a fixed list, not
  free text. An automatic approval covers a whole batch or none of it, and anything uncertain goes
  to a human (turnstone's Smart Approvals).
- **F5 — budgets subdivide** down the tree: crew, then task, then delegated worker.

## Open — agnostic only

Found while building, grouped by area. H and B numbers in this file are those of the
[2026-10-03 landscape review](research/2026-10-03-herdr-and-multi-agent-landscape.md).

### API schema

From [ADR 0015](../adr/0015-the-http-api-is-described-by-a-generated-schema.md)'s review, 2026-11-05.
Each needs its source made a table first, or it would be a hand-kept copy, which is what the ADR exists
to remove.

- [ ] **Nested response shapes (before the freeze).** H5's fourth change covers only top-level keys.
- [ ] **Per-handler 4xx statuses (before the freeze).** The route modules' "Route | Codes" headers and
  `state.md` keep them today.
- [ ] **A machine-readable `code` for the 422 refusals (before the freeze):** `unknown_field` and
  `refused_field`. Today they are `{"error": …}` only, with four different message forms
  (`src/engine/request.cyr:668`, `:477`, `src/engine/agentdef.cyr:339`, `src/routes/plugins.cyr:76`,
  `src/routes/auth.cyr:53`).

### Audit chain

- [ ] **The audit route serves only the newest 1024 entries** (ADR 0011). A ranged, allocator-aware
  read in libro would let it page the whole trail. Recorded in libro's roadmap ("Ideas",
  2026-10-03), not slotted until a deployment needs more than the newest 1024 entries.

### Memory

- [ ] **An audited request keeps libro's entry on the global heap** (~250 B per audit record,
  measured at 0.1.15 by `tests/request_alloc.tcyr`'s `_t_libro_record_cost`). Every other byte a
  request path kept is in the request's arena — dispatch's since 0.1.15, the serve adapter's since
  0.1.16, a refused crew or definition body's since 0.1.17 — and `request_alloc` and `server_span`
  hold them to 0.
  `chain_append` builds an entry (struct, timestamp, hash, algorithm Strs) per append; a streaming
  chain keeps only its hash. libro 2.9.0's `chain_append_nokeep` reuses one scratch entry but
  returns only the head hash, and agnostic needs the entry to store it (`patrastore_append`) and
  to copy it into the kept ring. The ask, for libro: an append that builds its entry in a caller's
  allocator, or a `nokeep` that hands back the scratch entry for the duration of the call. Then
  re-pin and drop `_t_libro_record_cost`'s allowance. Filed with libro.
- The outbound calls' remaining bytes (an exporter batch, an inference call) are in sandhi's
  dispatch path; see "Upstream".
- [ ] **Under sustained load the outcome writes fall behind**, by about 200 crews a second against 86
  here (ADR 0022). A graceful stop drains the backlog, and a crash loses it to `interrupted`. Nothing
  bounds it but the load. If a deployment meets this, batching several outcomes per fsync is the next
  step; BATCH mode as it stands loses the outcome-before-delete ordering (see Performance).
- [ ] **Audit open holds the whole trail** (`src/engine/audit.cyr:251`): 589 B and ~16 µs per entry, so
  100,000 entries take 1.4 s and 59 MB for life. Needs a streaming verify read from libro, beside the
  ranged read already recorded.

### Telemetry

- [ ] **OTel variables not read** (ADR 0018): `OTEL_SDK_DISABLED` and the sampler variables
  (`OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG`). Add them only with a deployment that needs
  them.
- [ ] → **agnosai**: an operator switch to restart an untrusted inbound trace (agnosai's ADR 023
  follow-up). Until then a `-00` traceparent switches off span export for the sender's own crews
  (ADR 0018).

### Performance

- [ ] **On the Raspberry Pi, load-test step 9 failed once** (0.4.6, 2026-12-21): 19 of 900 tool-calling crews ended `failed`
  after steps 1 to 7. Step 9 alone passed four runs of four and the whole sequence passed once more. The script removes its
  work directory, so the error went with it: keep the directory and print a failed crew's `error` when a step fails, then
  run the sequence on the Pi until it shows again.
- [ ] **A burst past the ledger's 1024 crews in flight** reads `unknown` for the crews it pushes out. By design, but a real
  gateway keeps a crew in flight far longer than a placeholder does, so one burst reaches it (found by load-test step 9).

From the audit's performance review, at 10,000 crews.

- ⛔ **Measured, and not to do:** a transaction around a finished crew's writes (31.5 ms against
  11.5 ms autocommit), BATCH mode for them (7.4 ms, but it loses outcome-before-delete ordering on a
  power cut), and reusing prepared statements (22 µs against 50 µs, single-threaded only:
  `audit.cyr:88` records a process-killing fault from that shape).

## Upstream — owed by sibling repos

Each is fixed at its source and reaches agnostic by a re-pin. Filings are in each repo's
`docs/development/issues/`.

- [ ] → **bayan**: what M8's PDF form needs (`2026-11-05-pdf-writer-gaps-for-a-qa-report.md`): refused
  text disappearing from a file that reports success, a long token running off the page, embedded
  fonts, a replacement mark a reader can see, and a flow and table layer. bayan reaches agnostic through
  the cyrius stdlib snapshot, so a fix arrives with a pin move.
- [ ] → **cyrius**: `_arena_grow` keeps a chunk per slightly larger allocation (`lib/alloc.cyr`). A need
  over the chunk size gets a chunk of its own in front of the next, and a chunk too small for what comes
  next is not looked at again, so needs that keep rising each keep one. agnostic keeps its chunks at
  least the body cap (ADR 0021), which covers bodies and not responses over 1 MiB. Filed with cyrius.
- [ ] → **sandhi**: one connection holds one worker while it is read (audit S2). A per-peer connection
  cap is what closes it, since `AGNOSTIC_REQUEST_MS` only shortens it. `AGNOSTIC_IDLE_MS` also has no
  effect on that wait: `_sandhi_server_wait_request` polls until the deadline, so a shorter idle
  limit is ignored. Accepted sockets have no `SO_SNDTIMEO` either.
- [ ] → **sigil**: SHA-256 runs in software on a Raspberry Pi 4 at about 2.2 MB/s, against about 330 MB/s with
  SHA-NI on x86_64. Since 0.4.4 a Pi hashes all six pages at each start, about 290 ms of its 530 ms (ADR 0039), and
  every token and audit entry goes through the same path. To file with sigil.
- [ ] → **patra**: a page slab per thread that writes, and nothing gives it back when a thread ends. A thread that
  writes once keeps ~18 KB for good, so agnostic's tool journal goes through one writer thread (ADR 0040). Filed with
  patra (`2026-12-21-agnostic-thread-keeps-slab-and-scratch-after-exit.md`, with a repro): its SQL scratch stays too, about
  37 KiB resident a thread under 1.17.3 and 28 KiB under 1.16.6. The ask is a release a thread calls before it exits; once
  patra has it, the journal can write from the task's own thread again.
- [ ] → **patra**: its database and WAL files are created 0644 (`lib/patra.cyr:404`, `:1379`). agnostic
  sets the database to 0600 at mount and uses no transaction, so no WAL exists today.
- [ ] → **sandhi**, through agnosai: an exporter batch still leaves ~480 B, and an inference call
  ~2.6 KB including the reply it keeps, on the global bump in sandhi's dispatch path (16 B is the
  stdlib's `sockaddr_in`). Filed with sandhi (CHANGELOG 0.1.14, Known).
- [ ] → **patra**: an over-length STR *query literal* is clamped (found by CNAME-255, 2026-10-04).
  `row_write_str` and `_str_hash64` (`lib/patra.cyr:2128`, `:2180`, 1.16.6) cut a literal over 255 bytes to
  its 255-byte prefix. So a `WHERE` on a STR column given a longer literal hashes and compares as
  that prefix. On a write, patra refuses an over-length value (`PATRA_ERR_ROWSZ`), so the two
  paths disagree.
  - Not reachable in agnostic today. Every STR it queries is capped below 255 bytes at the door:
    tenant keys at 64, settings at 64 and 255, and crew ids are UUIDs.
  - Fix direction: an upstream patra release that refuses an over-length literal the way it
    refuses an over-length value. Fix it at source; do not wrap it here. Then re-pin. Filed with patra.
- [ ] → **patra**: an INSERT whose page write fails reports success (found 2026-10-07, reading
  patra for 0.1.15's audit fix). `tbl_insert` (`lib/patra.cyr:4989`, 1.16.6) calls `page_write`
  three times and ignores each result, though `page_write` answers `PATRA_ERR_IO` or a WAL refusal;
  it returns `PATRA_OK`, and `_exec_insert` then commits the header. So a full disk or an I/O error
  loses the row while the caller is told it was stored. For agnostic: a crew outcome, a definition
  or a plugin document is reported saved and is not; an audit entry is counted appended, the chain's
  head moves to it, and the next start reports the trail `altered` at the entry after it.
  - Not reachable in a suite here (it needs an I/O error on write). Fix at source: propagate each
    `page_write` result out of `tbl_insert` (and check the other callers that ignore it), then
    re-pin through a cyrius fold. Filed with patra.
- [ ] → **patra**: reading the newest rows of a key reads every row of that key. `GET /crews` asks for
  one page since 0.2.3 and patra still scans and sorts the tenant's history first: 55 ms a request at
  10,000 crews, under the store lock, and it grows with the history. A second index on a table, or a
  composite one on (`scope`, `submitted`), ends it. Filed with patra.
- [ ] → **patra**: with 1.17.3, the 6.7.24 fold, load-test step 8's resident growth a crew varies from run to run: 448,
  1,196 and 1,682 B over three full runs of 0.4.6, where 0.4.5 read 914 B in each, and 0.4.6 with patra 1.16.6 put back
  read 932 and 914 B (2026-12-21). Step 8's check that memory stops growing passed every time, so it is no leak. Filed
  with patra (`2026-12-21-agnostic-resident-growth-varies-under-1.17.3.md`), with its per-thread page slab the first suspect.
- [ ] → **libro**: a release on cyrius 6.7.24, with patra 1.17.3 and sigil 3.14.9. libro 2.11.3 declares patra 1.16.6, so
  `cyrius.lock` pins 1.16.6's commit while `lib/patra.cyr` holds the 6.7.24 fold, 1.17.3 (`cyrius deps` keeps the stdlib
  leaf): the lock names bytes `lib/` does not hold (`docs/architecture/002`). Re-pin `[deps.libro]` once it is tagged.
- [ ] → **agnosai**: an `_a` form of `agnosai_team_member_new`. Without one, `src/engine/team.cyr` builds
  the record from its enum offsets, so that a team crew keeps nothing on the global heap (ADR 0037).
- [ ] → **bote**, through agnosai's tool registry (F1): the client half of MCP, so a crew's agents
  can call tools on external MCP servers. bote is the ecosystem's MCP layer (Settled decisions,
  2026-10-07). At 3.3.16 it is the server half — dispatch, six transports, sessions — plus a
  `HostRegistry` of permitted external hosts behind an SSRF guard, whose entries can already
  declare a `tools/call` capability. Nothing in it sends `initialize`, `tools/list` or `tools/call`
  to another server yet (checked 2026-10-07). Recorded in agnosai's roadmap (*C*, bote); not
  filed with bote yet.

## Decisions awaiting the user

Each is the user's, with a recommendation. Ask, record the answer under *Settled decisions*, and then do it. D4 said "full"
QA tools, so striking one is a change to that.

- **The four that only asked a model:** `TestPlanDecompositionTool`, `FuzzyVerificationTool`, `AITestGenerationTool` and
  `CodeAnalysisTestGeneratorTool`. The agent calling them is a model, so such a tool is the same model asked again on a
  second bill, measuring nothing. *Recommended: strike them.* If one is kept it
  needs a real computation, as the code analyser's parsing would, for a language agnostic can parse.
- **The five that need what no repo here has:** `MobileAppTestingTool`, `DesktopAppTestingTool` and `CrossPlatformTestingTool`
  need a device farm or Appium, and the former code answered with `random` or a config's own words. `AdvancedProfilingTool`
  needs a profiler inside the system under test. `ResilienceValidationTool` needs fault injection, and the former code
  returned constants. *Recommended: strike them, each with what would bring it back recorded under Later.*
- **The two that never had a class:** `CIPipelineIntegrationTool` can be agnosai's `delta_trigger_pipeline`, `delta_get_pipeline`
  and `delta_list_repos` (`agnosai_register_delta_builtins`) with a configured Delta URL. *Recommended: register those and map the
  name, once a Delta service is in reach.* `ArtifactManagementTool` needs the artefact store M8 would build first.
  *Recommended: strike it until that store exists.*
- **Tool upload (G10), its form.** agnosai's process and Python tiers are confined since 2.3.4, and a WASM module is
  checked at load since 2.3.5, where wasmtime is installed. Open: which of those it takes, who may upload (SUPER, as a
  plugin switch is?), whether a tool survives a restart, and how a tenant's tool is kept from another's. Neither tier
  isolates the network. *Recommended: WASM only, by SUPER, stored, and per deployment first.*

## Later — recorded, not scheduled

- **A per-agent context cost in the Swarm Command simulator** (recorded at B3,
  [ADR 0014](../adr/0014-the-estimators-one-agent-baseline-is-its-own-model.md)): the tokens each
  new agent reads in before it works — its brief, the plan, its parent's context — as a per-role or
  swarm-wide knob, **default 0, so no existing estimate changes**. Today a swarm's only token
  overhead in the simulator is orchestration and lead coordination, 7–13% on the templates, while
  Anthropic measured a multi-agent system at about 15× a chat's tokens (the landscape review's
  figure) against about 4× for a single agent: roughly 3–4× one agent. So the one-agent baseline's
  token gap (88–98% of the swarm's tokens on the templates, p50 over eight seeds) is a floor. The
  knob is a change to the Sim's model; the estimate test that pins 0.4's figures proves the default
  leaves every estimate as it was.
- **MAST failure tags** (specification / inter-agent misalignment / verification) on failed crews
  in events and audit. Worth doing once F1–F3 make failures richer.
- **External coding agents as crew members over ACP.** Claude Code or Codex would be driven as
  structured JSON-RPC peers, not by scraping a PTY. This is a strategic option, not a
  commitment.
- **What the API schema leaves out, beyond the freeze** (ADR 0015; `docs/api/README.md`, "Known
  gaps"). What the freeze needs is scheduled under *API schema*. Neither of these can break a
  client, so neither is:
  - the reverse of the declared parts: a query parameter or header a handler starts reading without
    declaring it is caught only for the six known parameter names on GET routes
    (`tests/api_schema.tcyr`, `api/probes`). Closing it means handlers read parameters and headers
    through a per-route table the schema also reads;
  - an OpenAPI 3.1 rendering, which needed the field types ADR 0015 rejected it for want of, and has
    them since 0.4.0 (ADR 0028). It is one more generator over the same data, and standard tooling can produce
    clients from it, as turnstone produces its Python and TypeScript SDKs from its specs.
- **Agent skills, narrowed to the work** (recorded 2026-10-07; a maybe). A skill is a named
  procedure, instructions plus the tools it needs, in the SKILL.md shape `skills/agnostic/SKILL.md`
  already uses for coding agents. An agent definition or a task names the skills its work needs,
  and the agent sees only those: their instructions in its prompt, their tools within its grants. A
  skill can narrow what an agent sees and does, never widen it (F2's rule, under "Waiting on
  agnosai"). turnstone's skills carry instructions with allowed tools, an auto-approve policy and a
  token budget, applied when a session starts, and each role gets its own tool surface.
  - Open: where the catalogue lives (agnostic owns definitions and presets; the engine would
    inject the instructions and restrict the tools); whether instructions load on demand
    (SKILL.md's name and description first, the body when used); and whether the retained `focus`
    maps onto skills — it is free text on all 76 preset agents, and the engine has no slot for it.
  - A `skills` field on the agent model follows the three dispositions: refused by name until the
    engine acts on it, as the tool grant is (ADR 0040).
- **An evaluation harness: incorporate or port [model_testing](https://github.com/MacCracken/model_testing)**
  (recorded 2026-10-07). A Node bench, so far mostly a front end for testing a model with and
  without a harness, with more work needed. It scores the same goal in four modes — no harness,
  tools only, an output schema only, both — against a local system under test, over task families
  from tool selection, chained calls and long context to extraction, multi-turn policy and public
  anchors (GSM8K, IFEval, BFCL), and reports each harness delta with its significance. Its
  `@stress:injected` documents already measure what F1's output rule is for. Whether to
  incorporate it as it is or port it to Cyrius is decided when it is picked up.
  - Why: Swarm Command's simulator models time, tokens and cost, and has no model of answer
    quality ([ADR 0014](../adr/0014-the-estimators-one-agent-baseline-is-its-own-model.md)). This
    would measure quality. turnstone ships the same pair as `turnstone-eval` and a prompt optimizer.
  - Its tool modes read what a task's `tool_calls` records (ADR 0040).

## Settled decisions

Decided questions, kept so they are not re-asked. Every ADR in [`../adr/`](../adr/) is one too;
the six decisions of `CYRIUS-PORT-BRIEF.md` §7 are summarised in [`handoff.md`](handoff.md) §4.
M7's and M8's governing decisions stay with those milestones above, and the release shape has its
own section below.

- **2026-08-20 — Agnostic owns identity, thin**, adapted from SecureYeoman's working Cyrius probe
  (`secureyeoman/yeo-cy-test/src/auth.cyr`, 541 lines): HS256 JWT issue and verify; Argon2id
  credentials via `sigil` at sy-core's parameters (m=19456 KiB, t=2, p=1); API keys by `sigil`
  SHA-256 with a `ct_eq_bytes` constant-time compare; tenant CRUD in `patra` with tenant
  key-prefixing and a static role→permission table; webhook HMAC-SHA256; external-IdP verification
  only as an **additive** mode behind a fn-pointer validator. Built as M5 (CHANGELOG 0.1.1, M5
  parts 1–3).
  - **Login-abuse controls are load-bearing, not polish.** Argon2id at ~244 ms makes login a
    request-amplification lever: 8 concurrent attempts pushed `GET /health` from 6 ms to 942 ms,
    and ~40 wedged a 4-worker pool. A per-IP token bucket (`src/auth/ratelimit.cyr`) and a
    worker-concurrency cap (the Argon2 buffer pool, `src/auth/crypto.cyr`) both shed with 429
    **before** any Argon2 work. A verify path does not write: patra fsyncs each write by default,
    and the oracle rewrote a key blob on every validation.
  - **Delegating to kavach was struck, not weighed.** kavach has no identity surface — a grep for
    user/role/apikey/tenant/jwt/oauth/session across all 48 files of `kavach/src/` returns
    nothing, and `credential.cyr` injects secrets *into* sandboxes; it authenticates nobody. There is no
    ecosystem IdP either (`iam` is a neofetch clone, `aegis` a policy daemon, `phylax` threat
    detection).
  - **Do not port the oracle's identity surface faithfully — most of it never ran.** Local
    password login cannot succeed (`_authenticate_local` reads `password_hash`, which `User` does
    not have); no user can create an API key (everyone is `VIEWER`, no role assignment exists, the
    endpoint needs `SUPER_ADMIN`); tenant API keys are read-only (the validator reads a key nothing
    writes); the three OAuth providers are unreachable (no caller passes a provider). Scope is what
    the oracle actually executes, for any further identity work too.
- **2026-08-20 — Agnostic's preset library is canonical; AgnosAI's becomes examples.** The two sets
  of 18 are unrelated content sharing a naming scheme: 15 names collide, and not one of the 15 has
  a matching description, agent roster or tool vocabulary. Agnostic's presets name 38 PascalCase QA
  tool classes, AgnosAI's 23 snake_case capabilities, and the intersection is empty. Agnostic's
  documents also carry five fields AgnosAI's schema has no slot for (`workflow_mode`; per-agent
  `focus`, `celery_queue`, `redis_prefix`, `allow_delegation`), which its parser would silently
  discard.
  Serving an AgnosAI preset would name tools Agnostic cannot resolve. A decision about content, not
  linkage: execution still goes through AgnosAI (`src/engine/presets.cyr`; CHANGELOG 0.1.1). The
  agnosai half is under "Upstream".
- **2026-08-20 — daimon Tier 1 registration is deferred**
  ([ADR 0002](../adr/0002-daimon-tier-1-deferred.md)): it cannot be implemented as written. M7 ships
  the tool registration that does work.
- **2026-08-21 — No `[deps.majra]`; the engine already owns the queue.**
  `agnosai_orchestrator_submit_crew` registers the crew, publishes its cancel flag and runs it on a
  detached thread. A second in-memory queue in front of it would be a second source of truth for
  status — the shape of `ORACLE-AUDIT.md` §3.4, added deliberately. `lib/majra.cyr` also exports ~40
  unprefixed names and unprefixed enum members (`ERR_NONE`…`ERR_IPC`); they are collision-free
  today, but M1 met a `var BACKEND_COUNT` collision nothing warned about. Durable queueing, if a real
  requirement appears, lands on `src/engine/ledger.cyr`. This supersedes CYRIUS-PORT-BRIEF D2's
  "majra owning the queue"; this entry is the only record of it.
- **2026-08-21 — Every request field is forwarded, refused by name, or retained and named.**
  "Forwarded or rejected" was too few: `focus` and `allow_delegation` are carried by the canonical
  presets, and the engine has no slot for either, so they are retained and named in an
  `unforwarded` array on every response. Three dispositions, all visible on the wire, no fourth.
  Why: the oracle dropped six fields silently (`ORACLE-AUDIT.md` §2.2; `gpu_strict` turned a
  hard-fail GPU requirement into a silent CPU fallback). (CHANGELOG 0.1.1, M3 part 2.)
- **2026-08-21 — `AGNOSTIC_CREW_MAX_CONCURRENT_TASKS` stays out until agnosai F5 enforces it.** It
  was removed before it shipped: `agnosai_orchestrator_budget` had no call sites and nothing read
  `max_concurrent_tasks`. `max_duration_secs` is read, so `AGNOSTIC_CREW_TIMEOUT_SECS` stays.
  (CHANGELOG 0.1.1, Removed.) F5 landed in agnosai 2.4.1, where the slot is how many crews run at once, so at 0.4.6 it came
  back as `AGNOSTIC_MAX_CONCURRENT_CREWS`, 1 to 1000, default 10.
- **2026-08-21 — Audit point 6 (path traversal): no request input reaches the filesystem.** Only
  `patra_open` and `patrastore_open` touch disk, both with operator config (`AGNOSTIC_DB_PATH`,
  `AGNOSTIC_AUDIT_PATH`). Persistence is a database keyed by validated identifiers, and those are
  closed sets — agent keys `[a-z0-9][a-z0-9-]*` (`agnostic_key_is_valid`), 18 compiled-in preset
  names, UUID crew ids — so a key that cannot contain `/` or `.` is safe by construction rather than
  by a `../` check. It re-opens at M8.
- **2026-10-03 — Not adopted from herdr:** coordinating by screen-scraping, and unsandboxed
  out-of-process plugins. agnostic's plugin model (ADRs 0004, 0005, 0007, 0010) is already
  stronger ([landscape review](research/2026-10-03-herdr-and-multi-agent-landscape.md)).
- **2026-10-03 — A crew a restart interrupted answers `interrupted`, not 404**
  ([ADR 0013](../adr/0013-a-crew-interrupted-by-a-restart-is-interrupted.md),
  [architecture 001](../architecture/001-what-survives-a-restart.md)). Submit writes a status-less
  in-flight row, and mount sweeps each one left to a terminal `interrupted`. Stored outcomes stay
  terminal-only and the ledger is never seeded from disk, which meets M4's objection to persisting
  non-terminal state by construction. Resuming a crew waits on agnosai F4.
- **2026-10-03 — The estimator's one-agent baseline is its own model**
  ([ADR 0014](../adr/0014-the-estimators-one-agent-baseline-is-its-own-model.md)): `soloRun`, at
  the swarm's own token spend, not the Sim with one agent allowed, so the Sim and its pinned
  estimates do not move.
- **2026-10-04 — No `events_lost` field on the event cursor** (H3, closed at 0.1.13 with no wire
  change). Since 0.1.9 a cursor older than the 256-event window gets every event still held, from
  the oldest, plus `missed`, the count the ring overwrote
  ([ADR 0009](../adr/0009-crew-progress-is-collected-by-the-server.md)). `events_lost: true` would
  restate `missed > 0` under a name that collides with `lost_events` (events the bus dropped before
  they were numbered); the oldest cursor still available is `events[0].seq`, and `after=0` already
  means "everything still held"; and re-reading `GET /api/v1/crews/{id}` recovers nothing mid-run.
  A real mid-run resync is agnosai F3's per-task snapshot.
- **2026-10-04 — A task carries selection hints**
  ([ADR 0017](../adr/0017-a-task-carries-selection-hints.md)): `required_tools`, `complexity`,
  `domain` and `gpu_required`, each checked strictly at the door, though they widen the public
  request before the v1.0 freeze. Without them agnosai's selection is degenerate: complexity alone
  decides, and the first agent with medium or unset complexity wins every task.
- **2026-10-07 — The MCP client is bote's.** A crew's agents reach external MCP servers through
  bote, the ecosystem's MCP layer, by way of agnosai's tool registry (F1). Neither agnostic nor
  agnosai carries its own MCP client. The client half is owed upstream (see "Upstream").
- **2026-11-05 — Provisioning is routes plus one recovery command** (parity question 1). The server
  claims its database for its whole life (`src/engine/store.cyr`), so a command could add a user only
  with the server stopped, and the WebGUI could not use it at all. Routes alone leave one hole:
  `agnostic_auth_bootstrap_a` acts only on an empty store, so a lost password on the last super admin
  has no way back. `agnostic admin reset-password` fills that hole and does nothing else. The rules are
  in [ADR 0023](../adr/0023-provisioning-is-routes-and-one-recovery-command.md).
- **2026-11-05 — A crew's target is a checked field on the crew, and a task may override it** (parity
  question 2). Prose gives agnostic nothing to check a tool's call against, and the system under test
  writes what those tools read. A task-only field means one copy per task and no single value for a
  listing or a report; the override covers a comparison of two systems. The field needs an operator's
  host list beside it, because a target is where load and security tools point. Details under M6.
- **2026-11-05 — Reports read crew outcomes** (parity question 3). A crew is the session, so a result
  model of its own would hold each run twice, need a writer, and with a client route let WRITE forge a
  result. The outcome gains a structured result and measured tool numbers; reports are rendered on
  request. Details under M8.
- **2026-11-05 — MCP mirrors agnostic's API, beside the 38 QA tools** (parity question 4). The 38 were
  already settled. The former 34 operations are not the list: five of them are one `run_crew`, and
  others name things agnostic replaced. An MCP tool calls its route's handler at its route's permission,
  and a QA tool call runs as a job, not on a request worker. Details under M7.
- **2026-11-08 — A preset names only what runs** (ADR 0040). Once a crew's agents call tools, an agent told it holds one
  it cannot call invents the finding, so the unwritten names came out of the presets and go back as each is written.
  `GET /api/v1/tools` counts all 38, so M6's number stays what it was.
- **2026-11-05 — A release records its benchmarks before its tag** (CLAUDE.md, Process step 7). A step
  after the tag waited on someone coming back to it, and 3 of 22 tagged versions had rows. A row now
  lands in the release commit, so its commit column names the parent with `-dirty` and its version
  column identifies it. CI's `bench-results.txt` stays each tag's own snapshot, from a runner the local
  trail cannot be compared with.
- **2026-11-05 — An API change updates the schema and the skill in the same change** (CLAUDE.md, Process
  step 5). The clause covers prose, which no tool can see. `scripts/check-skill.py` now fails on a route
  no skill names, because 10 of 27 routes were unnamed and nothing noticed; a route the server gains
  has to be taught, or listed as not taught.
- **2026-11-05 — ADR 0015 reviewed and accepted, and its gaps scheduled.** The design stands. M7's tools
  mirror the routes and need JSON input schemas, and a change to a type or a nested shape does not show
  in the snapshot diff, so field types land on 0.4.x and the rest before the freeze.
- **2026-11-05 — The coverage gate is execution coverage at 95%**, and a CI step. `cyrius coverage --exec`
  builds each suite instrumented and counts a function once a run enters it: 93% against 70% for
  reference coverage, which counted the route handlers as untested because the suites reach them
  through the dispatcher, and 98% once the 25 functions nothing called were gone. It is a floor: it says nothing of branches, and `main` and real signals are
  the boot probe's and the load test's.
- **2026-11-05 — Reports have a PDF form in 1.0, on bayan**, replacing the 2026-08-20 decision. bayan
  handles accents and tables. It cannot show text outside WinAnsi, so `✓`, `→` and non-Latin text need
  fonts it cannot embed yet. That and the other gaps are filed with bayan, and M8 says what agnostic does
  if they have not landed.

- **2026-11-06 — A GPU route, and no fleet route until there is a fleet.** Nothing in agnosai outside
  `src/fleet/` calls its schedulers or registry, and agnostic is one process on one database, so a fleet
  route would have nothing to read and would answer empty for ever. It comes when a deployment has
  more than one node. GPU has a source in `lib/ai-hwaccel.cyr`, and shipped at 0.4.1 as one route over a
  snapshot ([ADR 0032](../adr/0032-the-gpu-route-reads-the-host-once-and-binds-no-crew.md)). What is left of
  the former GPU surface, cross-crew slots and local inference, waits on something that places work on a
  GPU, which nothing here does.

## Release shape

**Decided 2026-08-20: one release, with M1–M9 shipping together as 1.0.0. Changed 2026-11-05: minor
lines, 0.2.x to 0.5.x**, as in the *Release plan* above.

1.0.0 is still the release that completes M6–M9, and `main` still stays green the whole way: every
line lands with its gates passing, and nothing is left "to be fixed before the cut". Patch releases
are tagged from `main` as work lands.

## Out of scope for v1.0

- **A TUI.** D3 scopes the GUI to a static bundle; a richer GUI comes later and a TUI is optional
  future work.
- **Re-implementing anything AgnosAI owns.** If a capability lives in the engine tier, Agnostic
  calls it — it does not fork it.
- **Kubernetes topology parity.** The oracle's multi-container postgres deployment does not survive
  the move to embedded `patra`, which is a single-file store, `flock`-arbitrated, with no
  client/server mode.
- **The oracle's benchmark numbers as a performance target** — they are invalid
  (`ORACLE-AUDIT.md` §4). The Cyrius line starts its own baseline.
- **A SecureYeoman compatibility shim.** SY can consume AgnosAI directly, so no shim is needed for
  v1.0. If one is wanted later it is *additive* — a translation layer mounted over the published
  API — and it is built then, against a real requirement, rather than pre-emptively shaping v1.0
  around a client that may never call us.
